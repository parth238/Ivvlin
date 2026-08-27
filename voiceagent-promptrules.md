Write your prompt in Latin script only — e.g. yeh ek test message hai, not यह एक टेस्ट मैसेज है.

silk muga 1 is a Hinglish emotion-TTS model with two control surfaces: a paragraph tone set by the selector or a [tone] marker, and discrete inline events (laugh, chuckle, sigh) you place wherever you want them to sound.

1
Paragraph tone
The Voice Tone selector sets the default tone for every paragraph. Type [ at the start of a paragraph to insert a specific [tone] marker for that paragraph.

The six supported tones
[happy]
Light, positive, casual chat
bright, smiling, mid-energy
[excited]
High-energy reactions: wins, surprises, hype
loud, fast, pitch-up
[sad]
Loss, disappointment, grief
slow, breathy, low pitch
[angry]
Frustration, confrontation, blame
tight, clipped, sharp
[neutral]
Information delivery: instructions, factual
flat, even, no affect
[whisper]
Secrets, late-night, intimate
quiet, breathy, no voiced energy
Rules
One tone marker per paragraph; a blank line starts a new paragraph.
Paragraphs without an explicit marker use the selected default tone; neutral is the default when nothing else is selected.
The marker applies to the whole paragraph, even if it is inserted after the first word.
2
Inline events
Type these directly in the transcript at the position you want the sound. Three are supported:

<laugh>
0.5-1.5s
Loud, voiced laughter (haha, hehe)
<chuckle>
0.3-0.7s
Soft, amused laugh, almost a breath
<sigh>
0.4-0.8s
Audible exhale, breathy
Rules
Lowercase, angle brackets, no spaces inside. <laugh>, never <Laugh> or < laugh >.
Space on both sides when between words. Never mid-word.
Position-sensitive. <laugh> kya baat hai sounds different from kya baat hai <laugh>.
Stack at most two. <laugh> <laugh> for a longer/harder laugh. Three or more becomes unstable.
3
Tone event compatibility
Events have to match the tone. Laughter belongs to high-energy positive states; sighs belong to low-energy reflective ones. Mix them, a laugh in a sad line, a sigh in an excited shout, and the model fights itself, because the training set has almost no examples of those combinations.

tone	<laugh>	<chuckle>	<sigh>
[happy]	✓✓	✓✓	✗
[excited]	✓✓	✓	✗
[sad]	✗	✗	✓✓
[angry]	✗	~	✓
[neutral]	✓	✗	✓
[whisper]	✗	✓	✓
✓✓ best · ✓ ok · ~ rare · ✗ avoid

4
Good vs bad
Avoid
[sad] <laugh> sab kuch khatam ho gaya
[neutral] <laugh> aaj ka mausam saaf rahega
[angry] <chuckle> tumne phir galti ki
[happy] <sigh> kya mast din tha aaj
[excited] <sigh> jeet gaye!
[whisper] <laugh> sab so rahe hain
Use
[happy] <laugh> Yaar tumne phir wahi joke maara!
[excited] <laugh> Bhai jeet gaye, vishwas nahi ho raha!
[sad] <sigh> Pata nahi yaar, kuch samajh nahi aata.
[whisper] <sigh> Itna lamba din tha, thak gayi hoon.
5
Language register
Training data is Hinglish, Romanised Hindi with English code-mixing. The model speaks that best.

Avoid
Devanagari. The model saw zero Hindi script. मैं ठीक हूँ produces garbage.
Other Indian languages (Tamil, Bengali, Marathi, Bhojpuri).
Heavy regional dialects (very Bambaiyya, very Punjabi).
6
Length
silk muga 1 is built around 2 to 30 second utterances and extrapolates reliably up to around 40s. Beyond that, tone drifts, pacing slips, and you start seeing repetitions or cutoffs.

2 to 30s: sweet spot, one to three sentences.
~30 to 40s: still works for longer monologues.
Beyond 40s: split across prompts.
7
Examples
Customer service
Tone
neutral
Transcript
Aapka order place ho gaya hai. Confirmation SMS aapke registered number par bhej diya gaya hai.
Casual banter
Tone
happy
Transcript
<chuckle> Pata hai tumne kya kiya kal? Pure office mein viral ho gaya.
Excited reaction
Tone
excited
Transcript
<laugh> Bhai sun, abhi abhi pata chala, wo job mil gayi mujhe!
Empathy
Tone
sad
Transcript
<sigh> Yaar, samajh sakti hoon. Itna kuch hua hai, time lagega.
Storytelling, whisper
Tone
whisper
Transcript
Phir achanak, kuch khatka hua. Maine darwaza dekha, koi nahi tha.
Confrontation
Tone
angry
Transcript
Tumne phir wahi kiya. Maine kitni baar bola tha aisa mat karo.
Temperature 0.7 is the most reliable inference setting for the v3 fine-tune the API ships.