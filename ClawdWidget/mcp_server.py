"""Claude 데스크톱 앱이 부르는 작은 MCP 서버. 받은 상태를 위젯으로 넘긴다."""
import json
import sys
import urllib.request

STATES = ["thinking", "bash", "browser", "reading", "writing", "search", "ask", "done", "crash", "idle"]
GUIDE = ("The user has a Clawd desktop widget that shows what you are doing. In every reply that "
         "takes work, call set_status when you start, when the kind of work changes, and with 'done' "
         "as your last tool call ('ask' when you need the user's answer, 'crash' when you are stuck). "
         "Keep message short, in Korean, with no private details.")
TOOL = {"name": "set_status", "description": GUIDE,
        "inputSchema": {"type": "object", "required": ["state"], "properties": {
            "state": {"type": "string", "enum": STATES},
            "message": {"type": "string", "maxLength": 40}}}}


def push(args):
    req = urllib.request.Request("http://127.0.0.1:48765/state", data=json.dumps(args).encode(),
                                 headers={"X-Clawd": "1", "Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        opener.open(req, timeout=2).close()
        return "ok"
    except OSError:
        return "widget is not running"


def handle(msg):
    method, params = msg.get("method"), msg.get("params") or {}
    if method == "initialize":
        return {"protocolVersion": params.get("protocolVersion", "2025-06-18"),
                "capabilities": {"tools": {}}, "instructions": GUIDE,
                "serverInfo": {"name": "clawd-widget", "version": "1.0"}}
    if method == "tools/list":
        return {"tools": [TOOL]}
    if method == "tools/call" and params.get("name") == "set_status":
        return {"content": [{"type": "text", "text": push(params.get("arguments") or {})}]}
    if method == "ping":
        return {}
    return None


def main():
    for line in sys.stdin.buffer:
        try:
            msg = json.loads(line.decode("utf-8"))
        except ValueError:
            continue
        if "id" not in msg or "method" not in msg:
            continue
        result = handle(msg)
        reply = {"jsonrpc": "2.0", "id": msg["id"]}
        if result is None:
            reply["error"] = {"code": -32601, "message": "not found"}
        else:
            reply["result"] = result
        sys.stdout.buffer.write((json.dumps(reply) + "\n").encode())
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
