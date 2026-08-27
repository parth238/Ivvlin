const agentId = "agent_1601kya727wxesjs3df9ebezx97y";
const lastKnownGoodVersion = "agtvrsn_9101kyjb16mdedyt85pwbj03fpkm";
const apiKey = process.env.ELEVENLABS_API_KEY?.trim();

if (!apiKey) throw new Error("ELEVENLABS_API_KEY is missing.");

const headers = { "xi-api-key": apiKey, "Content-Type": "application/json" };
const priorUrl = new URL(`https://api.elevenlabs.io/v1/convai/agents/${agentId}`);
priorUrl.searchParams.set("version_id", lastKnownGoodVersion);
const priorResponse = await fetch(priorUrl, { headers });
if (!priorResponse.ok) throw new Error(`Could not read known-good Vaani version: ${priorResponse.status}`);

const prior = await priorResponse.json();
const { tools: _derivedTools, ...prompt } = prior.conversation_config.agent.prompt;
const restoreResponse = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${agentId}`, {
  method: "PATCH",
  headers,
  body: JSON.stringify({ conversation_config: { agent: { prompt } } }),
});

if (!restoreResponse.ok) throw new Error(`Could not restore known-good Vaani prompt: ${restoreResponse.status} ${await restoreResponse.text()}`);
console.log("Restored Vaani-Site booking to its last known-good prompt configuration.");
