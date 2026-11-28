// `npm run ai:test` — verifies the Gemini connection without starting the server.
import 'dotenv/config';
import { geminiModel, isGeminiConfigured, listGeminiModels, pingGemini, suggestFlashModel } from '../src/ai/gemini.js';

async function main() {
  if (!isGeminiConfigured()) {
    console.log('FAIL: GEMINI_API_KEY is not set in server/.env (app will run on local rules only).');
    process.exit(1);
  }
  console.log(`Configured model: ${geminiModel()}`);

  const models = await listGeminiModels();
  if (models) {
    const flash = models.filter((m) => m.includes('flash'));
    console.log(`Available generateContent models: ${models.length} (flash: ${flash.join(', ') || 'none'})`);
    console.log(`Suggested Flash model: ${suggestFlashModel(models) ?? 'none found'}`);
    if (!models.includes(geminiModel())) {
      console.log(`WARNING: configured model "${geminiModel()}" is not in the list for this key.`);
    }
  } else {
    console.log('Model listing failed (see warning above).');
  }

  const { result, meta } = await pingGemini();
  if (result) {
    console.log(`OK: structured JSON call succeeded in ${meta?.latencyMs} ms -> ${JSON.stringify(result)}`);
  } else {
    console.log(`FAIL: ${meta?.error} (status ${meta?.status ?? '-'}, ${meta?.latencyMs} ms)`);
    process.exit(1);
  }
}
main();
