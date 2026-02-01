import { WebSocketServer, WebSocket } from "ws";

const wss = new WebSocketServer({ port: 8080 });
const rooms = new Map(); // room -> Set<socket>

wss.on("connection", (socket, request) => {
  socket.room = null;
  socket.username = "Anonymous";

  socket.on("message", (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch (err) {
      socket.send(JSON.stringify({ type: "system", text: "Invalid JSON" }));
      return;
    }

    // JOIN ROOM
    if (msg.type === "join") {
      socket.username = msg.username || "Anonymous";
      const room = msg.room;

      if (socket.room) {
        leaveRoom(socket);
      }

      socket.room = room;

      if (!rooms.has(room)) rooms.set(room, new Set());
      rooms.get(room).add(socket);

      broadcastMembers(room);
      broadcastSystem(room, `${socket.username} joined the room`);

      socket.send(JSON.stringify({
        type: "system",
        text: `Joined room: ${room}`
      }));

      return;
    }

    // MESSAGE
    if (msg.type === "message") {
      if (!socket.room) {
        socket.send(JSON.stringify({ type: "system", text: "Join a room first" }));
        return;
      }

      const roomSockets = rooms.get(socket.room);
      for (const client of roomSockets) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({
            type: "chat",
            from: socket.username,
            text: msg.text
          }));
        }
      }
    }

    // LEAVE ROOM
    if (msg.type === "leave") {
      leaveRoom(socket);
      socket.room = null;
      socket.send(JSON.stringify({ type: "system", text: "Left room" }));
    }
  });

  socket.on("close", () => {
    leaveRoom(socket);
  });
});

function leaveRoom(socket) {
  const room = socket.room;
  if (!room) return;

  const set = rooms.get(room);
  if (!set) return;

  set.delete(socket);

  if (set.size === 0) rooms.delete(room);

  broadcastMembers(room);
  broadcastSystem(room, `${socket.username} left the room`);
}

function broadcastMembers(room) {
  const set = rooms.get(room);
  if (!set) return;

  const members = [...set].map(s => s.username);

  for (const client of set) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        type: "members",
        members
      }));
    }
  }
}

function broadcastSystem(room, text) {
  const set = rooms.get(room);
  if (!set) return;

  for (const client of set) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        type: "system",
        text
      }));
    }
  }
}

console.log("WebSocket server running on ws://localhost:8080");
