using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "main", worker = .app),
    (name = "disk", disk = (path = "do-storage", writable = true)),
  ],
  sockets = [ (name = "http", address = "*:8787", http = (), service = "main") ],
);

const app :Workerd.Worker = (
  modules = [ (name = "worker.mjs", esModule = embed "worker.mjs") ],
  compatibilityDate = "2026-10-01",
  durableObjectStorage = (localDisk = "disk"),
  durableObjectNamespaces = [ (className = "ChatSessionObject") ],
);
