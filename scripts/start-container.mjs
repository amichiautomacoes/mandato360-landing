import { spawn } from "node:child_process";

const children = [];
let stopping = false;

function signalChildren(signal) {
  for (const child of children) {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      child.kill(signal);
    }
  }
}

function stop(exitCode) {
  if (stopping) return;

  stopping = true;
  process.exitCode = exitCode;
  signalChildren("SIGTERM");
  setTimeout(() => signalChildren("SIGKILL"), 8000).unref();
}

function start(name, command, args, env = process.env) {
  const child = spawn(command, args, { env, stdio: "inherit" });
  children.push(child);

  child.on("error", (error) => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });

  child.on("exit", (code, signal) => {
    if (stopping) return;

    console.error(`${name}: processo encerrado (${signal ?? code})`);
    stop(1);
  });
}

process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));

start("FastAPI", "/opt/mandato360-api/.venv/bin/python", [
  "-m", "uvicorn", "eleitoral.api.main:app", "--host", "127.0.0.1", "--port", "8000",
]);
start("Next.js", process.execPath, ["server.js"], {
  ...process.env,
  MANDATO360_API_URL: "http://127.0.0.1:8000",
});
