let ioInstance = null;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

export function emitNewMessage(connectionId, message) {
  if (ioInstance) {
    ioInstance.to(`room-${connectionId}`).emit("new-message", message);
  }
}
