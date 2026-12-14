const endpoints = [
  `http://127.0.0.1:${process.env.PORT || 8501}/api/health`,
  "http://127.0.0.1:8000/health",
];

for (const endpoint of endpoints) {
  try {
    const response = await fetch(endpoint, {
      redirect: "error",
      signal: AbortSignal.timeout(2000),
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await response.arrayBuffer();
  } catch (error) {
    console.error(`${endpoint}: ${error.message}`);
    process.exitCode = 1;
  }
}
