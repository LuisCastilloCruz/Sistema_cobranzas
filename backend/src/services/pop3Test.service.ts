import net from "net";
import tls from "tls";

type SecurityMode = "NONE" | "SSL_TLS" | "STARTTLS";

function readLine(socket: net.Socket, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const onData = (d: Buffer) => {
      buf += d.toString("utf8");
      const idx = buf.indexOf("\r\n");
      if (idx !== -1) {
        cleanup();
        resolve(buf.slice(0, idx));
      }
    };
    const onErr = (e: any) => {
      cleanup();
      reject(e);
    };
    const t = setTimeout(() => {
      cleanup();
      reject(new Error("Timeout leyendo respuesta POP3"));
    }, timeoutMs);

    function cleanup() {
      clearTimeout(t);
      socket.off("data", onData);
      socket.off("error", onErr);
    }

    socket.on("data", onData);
    socket.on("error", onErr);
  });
}

function writeLine(socket: net.Socket, line: string) {
  socket.write(line + "\r\n");
}

export async function testPop3(input: {
  host: string;
  port: number;
  security: SecurityMode;
  username: string;
  password: string;
  timeoutSeconds: number;
}) {
  const timeoutMs = input.timeoutSeconds * 1000;

  // 1) conectar
  let socket: net.Socket;

  if (input.security === "SSL_TLS") {
    socket = tls.connect({
      host: input.host,
      port: input.port,
      servername: input.host,
      rejectUnauthorized: true
    });
  } else {
    socket = net.connect({ host: input.host, port: input.port });
  }

  socket.setTimeout(timeoutMs, () => {
    socket.destroy(new Error("Timeout de socket POP3"));
  });

  // banner
  const banner = await readLine(socket, timeoutMs);
  if (!banner.startsWith("+OK")) {
    socket.end();
    throw new Error("Servidor POP3 no respondió +OK en banner");
  }

  // 2) STARTTLS si aplica
  if (input.security === "STARTTLS") {
    writeLine(socket, "STLS");
    const stls = await readLine(socket, timeoutMs);
    if (!stls.startsWith("+OK")) {
      socket.end();
      throw new Error("El servidor no aceptó STLS/STARTTLS");
    }

    // upgrade a TLS
    const tlsSocket = tls.connect({
      socket,
      servername: input.host,
      rejectUnauthorized: true
    });
    socket = tlsSocket;
  }

  // 3) auth USER/PASS
  writeLine(socket, `USER ${input.username}`);
  const rUser = await readLine(socket, timeoutMs);
  if (!rUser.startsWith("+OK")) {
    socket.end();
    throw new Error("USER rechazado en POP3");
  }

  writeLine(socket, `PASS ${input.password}`);
  const rPass = await readLine(socket, timeoutMs);
  if (!rPass.startsWith("+OK")) {
    socket.end();
    throw new Error("PASS rechazado en POP3 (credenciales inválidas)");
  }

  // 4) quit
  writeLine(socket, "QUIT");
  await readLine(socket, timeoutMs).catch(() => {});
  socket.end();

  return { ok: true, banner };
}