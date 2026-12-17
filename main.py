import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
LEVELS_JS_PATH = os.path.join(PUBLIC_DIR, "js", "levels.js")
PORT = int(os.environ.get("PORT") or os.environ.get("SERVER_PORT") or 8080)

# Пароль для сохранения из /editor.html (можно сменить здесь или через переменную среды EDITOR_PIN)
EDITOR_PIN = os.environ.get("EDITOR_PIN", "ultimaeblan")

ALLOWED_EXT = (".html", ".png", ".jpg", ".jpeg", ".webp", ".css", ".js", ".ico", ".mp3", ".ogg", ".wav")
ALLOWED_HOSTS = {"velov.ctrlfree.host", "localhost", "127.0.0.1"}
VALID_TILE_CHARS = set(".#CMSALFWVDUHIBKTXZNGYQPEO")


def _js_str(val):
    return json.dumps(str(val), ensure_ascii=False)


def build_levels_js(levels, rooms):
    lines = [
        f"// {len(levels)} спидран-трасс и {len(rooms)} комнат бесконечного леса",
        "// Легенда: '#' земля, 'C' лёд, 'M' гриб, 'S' шипы, 'A' шипы-засада,",
        "// 'L' хрупкое бревно, 'F' еда, 'W'/'V' пила (гориз./верт.), 'D' роса,",
        "// 'U' ветер, 'H'/'I' движущаяся платформа, 'B' хрупкая стена, 'K' падающая шишка/сосулька,",
        "// 'T' проваливающийся пол, 'X' фальшивый пол, 'Z' бегущий шип, 'N' фальшивый гриб, 'G' невидимая стена,",
        "// 'Y' переворот гравитации, 'Q' взрывная фальшивая еда, 'P' старт, 'E' финиш",
        "",
        "export const SPEEDRUN_LEVELS = [",
    ]
    for i, lvl in enumerate(levels):
        lines.append("    {")
        lines.append(f"      id: {_js_str(lvl['id'])},")
        if lvl.get("finishTrap"):
            lines.append("      finishTrap: true,")
        if lvl.get("trollFinish"):
            lines.append("      trollFinish: true,")
        m = lvl["medals"]
        lines.append(
            f"      medals: {{ gold: {float(m['gold']):.1f}, silver: {float(m['silver']):.1f}, bronze: {float(m['bronze']):.1f} }},"
        )
        lines.append(f"      name: {_js_str(lvl['name'])},")
        lines.append(f"      desc: {_js_str(lvl['desc'])},")
        signs = lvl.get("signs")
        if isinstance(signs, dict) and signs:
            s_items = []
            for k, v in signs.items():
                if isinstance(v, list) and len(v) >= 2:
                    s_items.append(f"{_js_str(k)}: [{_js_str(v[0])}, {_js_str(v[1])}]")
            if s_items:
                lines.append("      signs: { " + ", ".join(s_items) + " },")
        lines.append("      rows: [")
        rows = lvl["rows"]
        for r_i, row in enumerate(rows):
            comma = "," if r_i < len(rows) - 1 else ""
            lines.append(f"        {_js_str(row)}{comma}")
        lines.append("      ]")
        comma = "," if i < len(levels) - 1 else ""
        lines.append(f"    }}{comma}")
    lines.append("  ];")
    lines.append("")
    lines.append("export const INFINITE_ROOMS = [")
    for i, room in enumerate(rooms):
        lines.append("    [")
        for r_i, row in enumerate(room):
            comma = "," if r_i < len(room) - 1 else ""
            lines.append(f"      {_js_str(row)}{comma}")
        comma = "," if i < len(rooms) - 1 else ""
        lines.append(f"    ]{comma}")
    lines.append("  ];")
    lines.append("")
    return "\n".join(lines)


def validate_payload(data):
    levels = data.get("levels")
    rooms = data.get("rooms")
    if not isinstance(levels, list) or not levels:
        return "Список трасс пуст"
    if not isinstance(rooms, list) or not rooms:
        return "Список комнат пуст"

    for idx, lvl in enumerate(levels):
        if not isinstance(lvl, dict):
            return f"Некорректный формат трассы #{idx + 1}"
        rows = lvl.get("rows")
        if not isinstance(rows, list) or len(rows) != 12:
            return f"Трасса #{idx + 1}: должно быть ровно 12 строк"
        w = len(rows[0]) if isinstance(rows[0], str) else 0
        if w < 12 or w > 300:
            return f"Трасса #{idx + 1}: ширина должна быть от 12 до 300"
        for row in rows:
            if not isinstance(row, str) or len(row) != w:
                return f"Трасса #{idx + 1}: все строки должны быть одинаковой ширины"
            if any(ch not in VALID_TILE_CHARS for ch in row):
                return f"Трасса #{idx + 1}: недопустимый символ в карте"
        medals = lvl.get("medals") or {}
        for k in ("gold", "silver", "bronze"):
            try:
                float(medals[k])
            except Exception:
                return f"Трасса #{idx + 1}: некорректное время медали {k}"
        signs = lvl.get("signs")
        if signs is not None:
            if not isinstance(signs, dict):
                return f"Трасса #{idx + 1}: некорректный формат табличек"
            for sk, sv in signs.items():
                if not isinstance(sk, str) or not isinstance(sv, list) or len(sv) < 2:
                    return f"Трасса #{idx + 1}: некорректная запись таблички"
                if len(str(sv[0])) > 40 or len(str(sv[1])) > 40:
                    return f"Трасса #{idx + 1}: текст таблички слишком длинный (макс. 40)"

    for idx, room in enumerate(rooms):
        if not isinstance(room, list) or len(room) != 12:
            return f"Комната #{idx + 1}: должно быть ровно 12 строк"
        for row in room:
            if not isinstance(row, str) or len(row) != 16:
                return f"Комната #{idx + 1}: ширина комнаты должна быть ровно 16"
            if any(ch not in VALID_TILE_CHARS for ch in row):
                return f"Комната #{idx + 1}: недопустимый символ в карте"
    return None


class GameHandler(SimpleHTTPRequestHandler):
    server_version = "ForestDelivery"
    sys_version = ""
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
    }

    def list_directory(self, path):
        self.send_error(403, "Forbidden")
        return None

    def _send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _is_request_allowed(self):
        path = self.path.split("?", 1)[0]
        if ".." in path or "/." in path:
            return False
        if path != "/" and not path.endswith(ALLOWED_EXT):
            return False

        if path.startswith("/assets/"):
            fetch_site = self.headers.get("Sec-Fetch-Site", "").strip().lower()
            if fetch_site and fetch_site not in ("same-origin", "same-site"):
                return False
            referer = self.headers.get("Referer", "").strip()
            if referer:
                ref_host = (urlparse(referer).hostname or "").lower()
                if ref_host and ref_host not in ALLOWED_HOSTS:
                    return False

        return True

    def do_GET(self):
        if not self._is_request_allowed():
            self.send_error(403, "Forbidden")
            return
        super().do_GET()

    def do_HEAD(self):
        if not self._is_request_allowed():
            self.send_error(403, "Forbidden")
            return
        super().do_HEAD()

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path != "/api/save-levels":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 2_000_000:
            self._send_json(400, {"ok": False, "error": "Некорректный размер запроса"})
            return

        try:
            raw = self.rfile.read(length)
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json(400, {"ok": False, "error": "Ошибка JSON"})
            return

        pin = str(self.headers.get("X-Editor-Pin") or data.get("pin") or "").strip()
        if pin != EDITOR_PIN:
            self._send_json(403, {"ok": False, "error": "Неверный пароль редактора"})
            return

        err = validate_payload(data)
        if err:
            self._send_json(400, {"ok": False, "error": err})
            return

        try:
            js_code = build_levels_js(data["levels"], data["rooms"])
            if os.path.exists(LEVELS_JS_PATH):
                with open(LEVELS_JS_PATH, "rb") as src_f:
                    with open(LEVELS_JS_PATH + ".bak", "wb") as bak_f:
                        bak_f.write(src_f.read())
            tmp_path = LEVELS_JS_PATH + ".tmp"
            with open(tmp_path, "w", encoding="utf-8") as out_f:
                out_f.write(js_code)
            os.replace(tmp_path, LEVELS_JS_PATH)
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Ошибка записи файла: {exc}"})
            return

        self._send_json(200, {
            "ok": True,
            "levels": len(data["levels"]),
            "rooms": len(data["rooms"]),
        })

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        self.send_header(
            "Content-Security-Policy",
            "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        if path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=86400")
        else:
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        super().end_headers()


if __name__ == "__main__":
    handler = partial(GameHandler, directory=PUBLIC_DIR)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), handler)
    print(f"Serving Forest Delivery (public/) on 0.0.0.0:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
