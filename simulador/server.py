#!/usr/bin/env python3
"""Servidor del simulador del BioTilt Rotator.

Compila el firmware (firmware/src/main.cpp o un archivo de firmware/src/pasos/)
para el computador con el Arduino.h simulado, lo ejecuta y conecta su E/S con
la página web del simulador. Al guardar un .cpp se recompila y reinicia solo.

Uso:  python3 simulador/server.py [--port 8765]
"""
import argparse
import json
import os
import queue
import re
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SRC = RAIZ / "firmware" / "src"
SIM = RAIZ / "simulador"
BUILD = SIM / "build"
MONTAJE = SIM / "montaje.json"  # cables que arma el usuario (se crea solo)
CXX = os.environ.get("CXX", "clang++")


def fuentes():
    lista = []
    if (SRC / "main.cpp").exists():
        lista.append("main.cpp")
    lista += sorted(f"pasos/{p.name}" for p in (SRC / "pasos").glob("*.cpp"))
    return lista


class Simulador:
    def __init__(self):
        self.lock = threading.Lock()
        self.clientes = []
        self.proc = None
        self.actual = "main.cpp"
        self.pot = 2457  # ~12 RPM en main.cpp
        self.ruido = True
        self.build = {"ok": True, "log": ""}
        self.fw_micro = None

    # ---------- eventos hacia la página ----------
    def emitir(self, evento):
        datos = json.dumps(evento)
        with self.lock:
            for q in list(self.clientes):
                q.put(datos)

    def hola(self):
        return {"type": "hello", "sources": fuentes(), "current": self.actual,
                "fwMicro": self.fw_micro, "build": self.build,
                "pot": self.pot, "noise": self.ruido}

    # ---------- compilación y ejecución ----------
    def compilar(self, rel):
        BUILD.mkdir(exist_ok=True)
        salida = BUILD / ("fw_" + re.sub(r"\W", "_", rel))
        cmd = [CXX, "-std=c++17", "-O2", "-Wno-unused-variable", "-I", str(SIM / "arduino"),
               str(SRC / rel), str(SIM / "host" / "host_main.cpp"), "-o", str(salida)]
        r = subprocess.run(cmd, capture_output=True, text=True)
        return r.returncode == 0, (r.stdout + r.stderr).strip(), salida

    def iniciar(self, rel=None):
        if rel:
            self.actual = rel
        self.detener()
        texto = (SRC / self.actual).read_text(encoding="utf-8", errors="replace")
        m = re.search(r"(?:MICROPASOS|MICROSTEPS)\s*=\s*(\d+)", texto)
        self.fw_micro = int(m.group(1)) if m else None
        self.emitir({"type": "building", "current": self.actual})
        ok, log, binario = self.compilar(self.actual)
        self.build = {"ok": ok, "log": log}
        print(f"[sim] compilar {self.actual}: {'OK' if ok else 'ERROR'}", flush=True)
        if not ok:
            print(log, flush=True)
            self.emitir(self.hola())
            return
        self.proc = subprocess.Popen([str(binario)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     text=True, bufsize=1)
        self.enviar(f"P {self.pot}")
        self.enviar(f"N {1 if self.ruido else 0}")
        self.emitir(self.hola())
        self.emitir({"type": "reset"})
        threading.Thread(target=self.leer, args=(self.proc,), daemon=True).start()

    def detener(self):
        if self.proc and self.proc.poll() is None:
            self.proc.kill()
            self.proc.wait()
        self.proc = None

    def enviar(self, linea):
        p = self.proc
        if p and p.poll() is None:
            try:
                p.stdin.write(linea.replace("\n", " ") + "\n")
                p.stdin.flush()
            except (BrokenPipeError, ValueError):
                pass

    def leer(self, proc):
        for linea in proc.stdout:
            linea = linea.rstrip("\n")
            if linea.startswith("T "):
                try:
                    ev = json.loads(linea[2:])
                except json.JSONDecodeError:
                    continue
                ev["type"] = "tele"
                self.emitir(ev)
            elif linea.startswith("S "):
                _, ms, *resto = linea.split(" ", 2)
                self.emitir({"type": "serial", "t": int(ms), "text": resto[0] if resto else ""})
        if proc is self.proc:
            self.emitir({"type": "exit", "code": proc.wait()})

    # ---------- recompilar al guardar ----------
    def vigilar(self):
        def firma():
            archivos = [SRC / self.actual, *(SIM / "arduino").glob("*"), *(SIM / "host").glob("*")]
            return (self.actual, tuple(f.stat().st_mtime for f in archivos if f.exists()))
        ultima = firma()
        while True:
            time.sleep(0.5)
            try:
                f = firma()
            except FileNotFoundError:
                continue
            if f != ultima:
                cambio_de_archivo = f[0] != ultima[0]
                ultima = f
                if cambio_de_archivo:  # lo reinició la página al elegir otro archivo
                    continue
                print(f"[sim] cambio detectado en {self.actual}, recompilando…", flush=True)
                self.iniciar()


sim = Simulador()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def enviar_archivo(self, ruta, tipo):
        cuerpo = ruta.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        web = SIM / "web"
        tipos = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                 ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8"}
        if self.path in ("/", "/index.html"):
            self.enviar_archivo(web / "index.html", tipos[".html"])
        elif self.path == "/montaje":
            if MONTAJE.exists():
                self.enviar_archivo(MONTAJE, "application/json")
            else:
                self.send_response(204)
                self.end_headers()
        elif self.path != "/events" and not self.path.startswith("/events?"):
            ruta = (web / self.path.lstrip("/").split("?")[0]).resolve()
            if web.resolve() in ruta.parents and ruta.is_file() and ruta.suffix in tipos:
                self.enviar_archivo(ruta, tipos[ruta.suffix])
            else:
                self.send_error(404)
        else:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            q = queue.Queue()
            with sim.lock:
                sim.clientes.append(q)
            try:
                self.wfile.write(f"data: {json.dumps(sim.hola())}\n\n".encode())
                self.wfile.flush()
                while True:
                    try:
                        datos = q.get(timeout=15)
                        self.wfile.write(f"data: {datos}\n\n".encode())
                    except queue.Empty:
                        self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                with sim.lock:
                    sim.clientes.remove(q)

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        cuerpo = self.rfile.read(n).decode("utf-8", errors="replace")
        if self.path == "/pot":
            sim.pot = max(0, min(4095, int(float(cuerpo))))
            sim.enviar(f"P {sim.pot}")
        elif self.path == "/noise":
            sim.ruido = cuerpo == "1"
            sim.enviar(f"N {cuerpo}")
        elif self.path == "/serial":
            sim.enviar(f"R {cuerpo}")
        elif self.path == "/fw":
            if cuerpo not in fuentes():
                self.send_error(400, "archivo desconocido")
                return
            threading.Thread(target=sim.iniciar, args=(cuerpo,), daemon=True).start()
        elif self.path == "/montaje":
            try:
                json.loads(cuerpo)
            except json.JSONDecodeError:
                self.send_error(400, "JSON invalido")
                return
            MONTAJE.write_text(cuerpo, encoding="utf-8")
        elif self.path == "/restart":
            threading.Thread(target=sim.iniciar, daemon=True).start()
        else:
            self.send_error(404)
            return
        self.send_response(204)
        self.end_headers()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--fw", default="main.cpp", help="archivo dentro de firmware/src")
    args = ap.parse_args()
    sim.iniciar(args.fw)
    threading.Thread(target=sim.vigilar, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    srv.daemon_threads = True
    print(f"[sim] abre http://localhost:{args.port}  (Ctrl+C para salir)", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        sim.detener()


if __name__ == "__main__":
    main()
