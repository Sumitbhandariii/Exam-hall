// Cloudflare Worker + Durable Object: one room per live quiz, everybody connects with a WebSocket.
import { DurableObject } from "cloudflare:workers";
import { Room } from "./room.js";

export class LiveRoom extends DurableObject {
  async fetch(req) {
    const id = new URL(req.url).pathname.split("/").pop();
    this.room ||= new Room(id, this.env);
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    server.addEventListener("message", e => this.room.onMessage(server, e.data));
    const bye = () => this.room.drop(server);
    server.addEventListener("close", bye); server.addEventListener("error", bye);
    setTimeout(() => { if (!server.user) { try { server.close(); } catch (e) { } } }, 10000);   // not logged in after 10s: disconnect
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/live\/([0-9a-f-]{36})$/i);
    if (!m) return new Response("Exam's Target live server");
    if (req.headers.get("Upgrade") !== "websocket") return new Response("WebSocket needed", { status: 426 });
    const ok = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    if (ok.length && !ok.includes(req.headers.get("Origin") || "")) return new Response("Not allowed", { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(m[1].toLowerCase())).fetch(req);
  },
};
