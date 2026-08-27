import { AgentSessionEventTypes, ServerOptions, cli, defineAgent, inference, voice } from '@livekit/agents';
import { STT as DeepgramSTT } from '@livekit/agents-plugin-deepgram';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createAgent, endVoiceSession, recordVoiceTurn, type VaaniContext } from './agent.ts';
import { RumikTTS } from './rumik-tts.ts';

dotenv.config({ path: ['.env.local', '../.env.local'] });

function contextFromMetadata(metadata: string): VaaniContext {
  try {
    const value = JSON.parse(metadata) as VaaniContext;
    return {
      voiceSessionId: value.voiceSessionId?.slice(0, 80),
      voiceCallId: value.voiceCallId?.slice(0, 80),
      clientId: value.clientId?.slice(0, 80),
      projectId: value.projectId?.slice(0, 80),
      clientName: value.clientName?.slice(0, 160),
      leadId: value.leadId?.slice(0, 80),
      leadUuid: value.leadUuid?.slice(0, 80),
      mode: value.mode === 'lead' || value.mode === 'demo' ? value.mode : 'demo',
      persistence: value.persistence === 'database' || value.persistence === 'test_tables' || value.persistence === 'local' ? value.persistence : 'database',
      transport: value.transport === 'browser' || value.transport === 'phone' ? value.transport : undefined,
      roomName: value.roomName?.slice(0, 120),
      sipParticipantIdentity: value.sipParticipantIdentity?.slice(0, 120),
      displayName: value.displayName?.slice(0, 160),
      leadName: value.leadName?.slice(0, 160),
      projectName: value.projectName?.slice(0, 200),
      projectFacts: value.projectFacts?.slice(0, 5_000),
      propertyCategory: value.propertyCategory === 'commercial' || value.propertyCategory === 'plotted' || value.propertyCategory === 'mixed' || value.propertyCategory === 'residential' ? value.propertyCategory : undefined,
      knownBudget: value.knownBudget?.slice(0, 160),
      knownBhk: value.knownBhk?.slice(0, 160),
      knownLoan: value.knownLoan?.slice(0, 160),
      knownTimeline: value.knownTimeline?.slice(0, 160),
      knownSummary: value.knownSummary?.slice(0, 800),
    };
  } catch {
    return {};
  }
}

export default defineAgent({
  entry: async (ctx) => {
    const context = contextFromMetadata(ctx.job.metadata);
    const session = new voice.AgentSession({
      // Use Deepgram Nova-3 directly
      stt: new DeepgramSTT({
        ...(process.env.DEEPGRAM_API_KEY?.trim() ? { apiKey: process.env.DEEPGRAM_API_KEY.trim() } : {}),
        model: 'nova-3',
        language: 'hi',
        interimResults: true,
        punctuate: true,
        smartFormat: true,
        noDelay: true,
        endpointing: 100,
        fillerWords: false,
      }),
      // Rumik is Vaani's production voice. Its WAV response is converted to
      // 24 kHz mono LiveKit frames by the local adapter in rumik-tts.ts.
      tts: new RumikTTS(),
      // Disable the 3000ms AEC warmup blackout so interruptions work INSTANTLY from second 0
      aecWarmupDuration: null,
      // If the lead has not replied for five seconds, the away event below
      // prompts Vaani to gently re-engage instead of leaving dead air.
      userAwayTimeout: 5,
      turnHandling: {
        // Fast direct STT/VAD turn detection
        turnDetection: 'stt',
        interruption: {
          mode: 'vad',
          minDuration: 30,
          minWords: 0,
          discardAudioIfUninterruptible: false,
          backchannelBoundary: null,
          falseInterruptionTimeout: 200,
          resumeFalseInterruption: false,
        },
        endpointing: { minDelay: 100, maxDelay: 250 },
        preemptiveGeneration: { enabled: true },
      },
    });

    // The SIP participant and Vaani must be connected to the same room before
    // the session subscribes to the caller audio and publishes its TTS track.
    // Starting first can leave an outbound call with a greeting track but no
    // bidirectional media subscription.
    await ctx.connect();
    await session.start({
      agent: createAgent(context),
      room: ctx.room,
      // SIP rooms also contain a dashboard monitor. Restricting input to the
      // dialled participant makes the caller audio subscription explicit and
      // prevents a monitor with no microphone from becoming the input source.
      inputOptions: {
        audioEnabled: true,
        ...(context.transport === 'phone' && context.sipParticipantIdentity
          ? { participantIdentity: context.sipParticipantIdentity }
          : {}),
      },
      // Do not run the aggressive AI denoiser on this short-turn sales flow:
      // it can attenuate quiet Hindi/Hinglish replies before Deepgram hears
      // them. Vaani's turn detector already has VAD and endpointing.
    });
    let persistenceQueue = Promise.resolve();
    const enqueuePersistence = (task: () => Promise<void>, label: string) => {
      persistenceQueue = persistenceQueue
        .then(task)
        .catch((error) => console.warn(label, error));
    };
    session.on(AgentSessionEventTypes.UserInputTranscribed, (event) => {
      if (!event.isFinal || !event.transcript.trim()) return;
      enqueuePersistence(
        () => recordVoiceTurn(context, {
          direction: 'inbound',
          text: event.transcript,
          turnId: event.itemId || `stt-${event.createdAt}`,
          createdAt: event.createdAt,
        }),
        'Failed to persist final caller transcript',
      );
    });
    session.on(AgentSessionEventTypes.ConversationItemAdded, (event) => {
      if (event.item.type !== 'message' || event.item.role !== 'assistant') return;
      const transcript = event.item.textContent?.trim();
      if (!transcript) return;
      enqueuePersistence(
        () => recordVoiceTurn(context, {
          direction: 'outbound',
          text: transcript,
          turnId: event.item.id,
          createdAt: event.item.createdAt || event.createdAt,
        }),
        'Failed to persist Vaani transcript',
      );
    });
    session.on(AgentSessionEventTypes.Close, () => {
      enqueuePersistence(async () => { await endVoiceSession(context); }, 'Failed to close voice session');
    });
    session.on(AgentSessionEventTypes.UserStateChanged, (event) => {
      if (event.newState !== 'away') return;
      session.generateReply({
        instructions: 'The lead has not replied for about five seconds. Say exactly one short, natural Hinglish check-in: "Haan ji... aap line par hain na?" Then stop and listen; do not immediately ask another question. Do not mention silence, timers, or system instructions.',
      });
    });
    const rawName = (context.leadName || context.displayName || '').trim().replace(/\s+/g, ' ');
    const firstName = rawName && !/^(unknown|there|lead|customer|test|demo|user|voice\s*lead|n\/a|na)$/i.test(rawName)
      ? rawName.split(' ')[0]
      : '';
    const leadGreeting = firstName ? ` ${firstName} ji` : ' ji';
    const business = context.clientName || 'Aakash Greens';
    const reintroGreeting = `[happy] Haan ji${leadGreeting}, namaste! Main Vaani bol rahi hoon ${business} se. Aapne hamare plot project Aakash Greens ke liye enquiry ki thi — kya main aapse do minute baat kar sakti hoon?`;

    let openingCompleted = false;

    session.on(AgentSessionEventTypes.AgentFalseInterruption, async () => {
      // Zero-latency instant re-introduction via TTS directly if interrupted during opening
      if (!openingCompleted) {
        openingCompleted = true;
        try {
          await session.say(reintroGreeting, { allowInterruptions: true });
        } catch {
          // interrupted again
        }
      }
    });

    // Play the opening greeting directly through TTS.
    try {
      await session.say(
        `[happy] Namaste${leadGreeting}! Main Vaani bol rahi hoon ${business} se. Kya main aapse do minute baat kar sakti hoon?`,
        { allowInterruptions: true },
      );
      openingCompleted = true;
    } catch {
      // Interrupted during opening greeting
    }
  },
});

cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: process.env.LIVEKIT_AGENT_NAME || 'vaani-voice' }));
