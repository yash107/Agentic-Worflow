import 'dotenv/config';

async function testOllama() {
  const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const ollamaModel = process.env.OLLAMA_MODEL || 'llama3.2';

  console.log('Testing Ollama connection...');
  console.log(`URL: ${ollamaBaseUrl}`);
  console.log(`Model: ${ollamaModel}\n`);

  try {
    // Test 1: Check if Ollama is running
    console.log('Test 1: Checking Ollama status...');
    const response = await fetch(`${ollamaBaseUrl}/api/tags`);
    const data = await response.json() as { models: any[] };
    
    if (data.models && data.models.length > 0) {
      console.log(`✅ Ollama is running with ${data.models.length} model(s)`);
      data.models.forEach((model: any) => {
        console.log(`   - ${model.name}`);
      });
    } else {
      console.log('❌ No models found');
      return;
    }

    // Test 2: Simple generation test
    console.log('\nTest 2: Testing simple generation...');
    const generateResponse = await fetch(`${ollamaBaseUrl}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ollamaModel,
        prompt: 'Hello, this is a test. Respond with just "OK" if you understand.',
        stream: false,
      }),
    });

    const generateData = await generateResponse.json() as { response: string };
    console.log(`✅ Generation successful`);
    console.log(`Response: ${generateData.response}`);

    // Test 3: JSON format test (for triage)
    console.log('\nTest 3: Testing JSON format (for AI triage)...');
    const jsonResponse = await fetch(`${ollamaBaseUrl}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ollamaModel,
        prompt: 'Respond with a JSON object: {"status": "working", "message": "test successful"}',
        format: 'json',
        stream: false,
      }),
    });

    const jsonData = await jsonResponse.json() as { response: string };
    const parsedJson = JSON.parse(jsonData.response);
    console.log(`✅ JSON format successful`);
    console.log(`Response: ${JSON.stringify(parsedJson, null, 2)}`);

    console.log('\n✅ All Ollama tests passed! Ready for monitoring system.');
    
  } catch (error) {
    console.error('❌ Ollama test failed:', error);
    console.error('\nMake sure:');
    console.error('1. Ollama is installed and running');
    console.error('2. Ollama server is accessible at http://localhost:11434');
    console.error('3. llama3.2 model is downloaded');
  }
}

testOllama();
