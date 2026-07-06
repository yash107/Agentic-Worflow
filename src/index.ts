import Orchestrator from './orchestrator';

async function main() {
  const orchestrator = new Orchestrator();

  try {
    await orchestrator.initialize();
    await orchestrator.runAllJourneys();
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await orchestrator.cleanup();
  }
}

main();

