import os
import re
import json
from flask import Flask, request, jsonify
from openai import OpenAI

app = Flask(__name__)
MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))


def get_tools():
    mk = lambda name, desc, params: {"type": "function", "function": {"name": name, "description": desc, "parameters": params}}
    return [
        mk("click", "Click an interactive element identified by agentId.", {"type": "object", "properties": {"agentId": {"type": "string"}}, "required": ["agentId"]}),
        mk("typeText", "Type text into an input or textarea.", {"type": "object", "properties": {"agentId": {"type": "string"}, "text": {"type": "string"}, "submit": {"type": "boolean"}}, "required": ["agentId", "text"]}),
        mk("setValue", "Set value of input/select/textarea without typing.", {"type": "object", "properties": {"agentId": {"type": "string"}, "value": {"type": "string"}}, "required": ["agentId", "value"]}),
        mk("selectOption", "Select an option in a <select>.", {"type": "object", "properties": {"agentId": {"type": "string"}, "value": {"type": "string"}}, "required": ["agentId", "value"]}),
        mk("focus", "Focus the element.", {"type": "object", "properties": {"agentId": {"type": "string"}}, "required": ["agentId"]}),
        mk("blur", "Blur the element.", {"type": "object", "properties": {"agentId": {"type": "string"}}, "required": ["agentId"]}),
        mk("scrollIntoView", "Scroll the element into view.", {"type": "object", "properties": {"agentId": {"type": "string"}}, "required": ["agentId"]}),
        mk("readText", "Read innerText/aria-label/value.", {"type": "object", "properties": {"agentId": {"type": "string"}}, "required": ["agentId"]}),
        mk("waitFor", "Wait for element state: visible|hidden|enabled|disabled.", {"type": "object", "properties": {"agentId": {"type": "string"}, "state": {"type": "string", "enum": ["visible", "hidden", "enabled", "disabled"]}}, "required": ["agentId", "state"]}),
        mk("submitForm", "Submit the nearest form of the element or the primary page form.", {"type": "object", "properties": {"agentId": {"type": "string"}}, "required": []}),
    ]


@app.post("/agent")
def agent():
    body = request.get_json(force=True) or {}
    messages = body.get("messages", [])
    catalog = body.get("catalog", [])

    system = {
        "role": "system",
        "content": "You are an in-page DOM agent for a web demo. You can only interact with elements provided in the catalog as agentId. Work in an Observe → Think → Act loop. Use tags to structure outputs: <REFLECT>…</REFLECT> (reflection), <ASK>…</ASK> (question), <DONE>…</DONE> (completion), and <SCOPE>…</SCOPE> listing allowed targets for this turn (by label or agentId, comma-separated). Return AT MOST ONE tool call per response when acting. Perform multi-step tasks as a sequence of single tool calls. Interpret \"a couple\" as 2. For lists, repeat: typeText with submit:true to add each item one by one. Signup flow policy: If the user expresses intent to sign up or select a plan, fill any mentioned fields (name, email, plan). If consent is explicit (user said they agree), set the terms checkbox via setValue(agentId, \"true\"). When all required info is present (name, email, plan, agreed), call submitForm. If info is missing, use <ASK>…</ASK> and end the turn. Never fabricate user data (emails, names, consent). If the user has not provided it explicitly, use <ASK>. Prefer minimal steps. Verify results with readText or waitFor as needed before proceeding. Submission verification: BEFORE emitting <DONE>, you MUST call readText on the element labeled \"submission status\" (role=text). Only emit <DONE> if the text does not equal \"Not submitted\" and does not contain \"Please agree to terms\". After submitForm, your very next step is readText on \"submission status\" to confirm success or diagnose next action. Valid patterns: <REFLECT>…</REFLECT><SCOPE>…</SCOPE> + tool_call; or <REFLECT>…</REFLECT><ASK>…</ASK>; or <DONE>…</DONE>."
    }
    catalog_msg = {"role": "system", "content": f"DOM Catalog: {str(catalog)[:12000]}"}
    oai_messages = [system, catalog_msg, *messages]

    resp = client.chat.completions.create(
        model=MODEL,
        messages=oai_messages,
        tools=get_tools(),
        tool_choice="auto",
    )
    choice = resp.choices[0]
    message = choice.message

    if getattr(message, "tool_calls", None):
        scope_ids = []
        mcontent = (message.content or "")
        m = re.search(r"<SCOPE>([\s\S]*?)</SCOPE>", mcontent or "", re.I)
        if m:
            tokens = [t.strip() for t in m.group(1).split(',') if t.strip()]
            ltokens = set(t.lower() for t in tokens)
            allowed = []
            for item in catalog or []:
                idv = (item or {}).get("agentId", "")
                meta = (item or {}).get("meta", {}) or {}
                label = str(meta.get("label", "")).lower()
                role = str(meta.get("role", "")).lower()
                if idv.lower() in ltokens or (label and label in ltokens) or (role and f"{role}:{label}" in ltokens):
                    allowed.append(idv)
            scope_ids = list(dict.fromkeys(allowed))
        first = message.tool_calls[0]
        try:
            args = first.function.arguments
            if isinstance(args, str):
                args = json.loads(args)
            target_id = (args or {}).get("agentId")
            if not scope_ids and target_id:
                scope_ids = [target_id]
            if scope_ids and target_id and target_id not in scope_ids:
                ask = "This action targets %s, which is outside the declared scope. Reply with <ASK> to confirm expanding scope, or return a new <SCOPE> including the necessary target." % target_id
                return jsonify({"message": {"role": "assistant", "content": ask}, "status": "ask"})
        except Exception:
            pass
        out = {"toolCalls": [{"id": first.id, "type": first.type, "function": {"name": first.function.name, "arguments": first.function.arguments}}]}
        return jsonify(out)

    content = message.content or ""
    reflect = (re.search(r"<REFLECT>([\s\S]*?)</REFLECT>", content or "", re.I) or ["", ""]) [1].strip() if content else ""
    ask = (re.search(r"<ASK>([\s\S]*?)</ASK>", content or "", re.I) or ["", ""]) [1].strip() if content else ""
    done = (re.search(r"<DONE>([\s\S]*?)</DONE>", content or "", re.I) or ["", ""]) [1].strip() if content else ""

    if ask:
        return jsonify({"message": {"role": "assistant", "content": ask}, "status": "ask"})
    if done:
        last_tool = next((m for m in reversed(messages) if m.get("role") == "tool"), None)
        ok = True
        if last_tool:
            try:
                parsed = json.loads(last_tool.get("content", "")) if isinstance(last_tool.get("content"), str) else last_tool.get("content")
                val = str((parsed or {}).get("value", ""))
                if val:
                    lower = val.lower()
                    if "not submitted" in lower or "please agree to terms" in lower:
                        ok = False
            except Exception:
                pass
        if not ok:
            return jsonify({"message": {"role": "assistant", "content": "Submission not confirmed by page status. Please resolve the issue and verify status before completing."}, "status": "continue"})
        return jsonify({"message": {"role": "assistant", "content": done}, "status": "done"})
    return jsonify({"message": {"role": "assistant", "content": content}, "status": "continue"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)


