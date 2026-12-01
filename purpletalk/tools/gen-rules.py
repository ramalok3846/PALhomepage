# PurpleTalk 규칙 블록(pt) 생성기 — database.rules.all.json 의 "pt" 구간을 만들어 끼워 넣어요.
# 규칙을 고칠 때는 이 파일을 고친 뒤 `python3 purpletalk/tools/gen-rules.py` → tools/test 의 rules.test.mjs 로 검증 → 콘솔에 게시.
import json, re, sys
import os
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','database.rules.all.json')
ADM="(auth != null && root.child('admins').child(auth.uid).val() === true)"
NB="(!root.child('pt/bans/'+auth.uid).exists() || (root.child('pt/bans/'+auth.uid+'/until').val() > 0 && root.child('pt/bans/'+auth.uid+'/until').val() < now))"
def mem(sid): return f"root.child('pt/members/'+{sid}+'/'+auth.uid).exists()"
def role(sid): return f"root.child('pt/members/'+{sid}+'/'+auth.uid+'/role').val()"
def mod(sid): return f"({role(sid)} === 'owner' || {role(sid)} === 'admin')"
RECENT = "(auth.token.auth_time != null && auth.token.auth_time > (now / 1000 - 900))"  # 최근 15분 안에 비밀번호/Google 로 다시 인증한 토큰
S=lambda mx: f"newData.isString() && newData.val().length <= {mx}"

def msg_node(member_expr, write_new_extra, write_existing_extra, edit_member=None):
    return {
      ".read": member_expr,
      ".indexOn": ["ts"],
      "$mid": {
        ".write": write_new_extra,
        ".validate": "newData.hasChildren(['u','n','ts']) && newData.child('u').val() === (data.exists() ? data.child('u').val() : auth.uid) && newData.child('ts').val() === (data.exists() ? data.child('ts').val() : now) && (newData.child('t').exists() || newData.child('img').exists() || newData.child('file').exists() || newData.child('po').exists()) && (data.exists() || !newData.child('rx').exists())",
        "u": {".validate": S(128)},
        "n": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 30"},
        "ts": {".validate": "newData.isNumber()"},
        "t": {".validate": S(2000), ".write": "auth != null && " + NB + " && data.exists() && newData.exists() && data.parent().child('u').val() === auth.uid && " + (edit_member or member_expr.replace("auth != null && ", "", 1))},
        "img": {".validate": "newData.isString() && newData.val().length <= 300000 && newData.val().beginsWith('data:image/')"},
        "file": {".validate": "newData.hasChildren(['name','data'])",
                 "name": {".validate": S(120)}, "type": {".validate": S(100)}, "size": {".validate": "newData.isNumber()"},
                 "data": {".validate": "newData.isString() && newData.val().length <= 1500000 && newData.val().beginsWith('data:')"},
                 "$o": {".validate": False}},
        "re": {".validate": "newData.hasChildren(['id'])", "id": {".validate": S(60)}, "n": {".validate": S(30)}, "t": {".validate": S(200)}, "$o": {".validate": False}},
        "fw": {".validate": S(30)},
        "sched": {".validate": "newData.isNumber()", ".write": "auth != null && " + NB + " && data.exists() && data.parent().child('u').val() === auth.uid && " + (edit_member or member_expr.replace("auth != null && ", "", 1))},
        "po": {".validate": "newData.hasChildren(['q','o'])", "q": {".validate": S(200)}, "o": {".validate": S(600)}, "m": {".validate": "newData.isBoolean()"}, "a": {".validate": "newData.isBoolean()"},
               "e": {".validate": "newData.isNumber()", ".write": "auth != null && data.parent().parent().child('u').val() === auth.uid && " + (edit_member or member_expr.replace("auth != null && ", "", 1))}, "$o": {".validate": False}},
        "pv": {"$uid": {".write": "auth != null && auth.uid === $uid && " + (edit_member or member_expr.replace("auth != null && ", "", 1)), ".validate": "newData.isString() && newData.val().length <= 40"}},
        "k": {".validate": "newData.val() === 'call' || newData.val() === 'sys'"},
        "ed": {".validate": "newData.isNumber()", ".write": "auth != null && " + NB + " && data.parent().child('u').val() === auth.uid && newData.exists() && " + (edit_member or member_expr.replace("auth != null && ", "", 1))},
        "rx": {"$emoji": {".validate": "$emoji.length <= 8", "$uid": {".write": "auth != null && auth.uid === $uid && "+member_expr.replace("auth != null && ","",1), ".validate": "newData.val() === true"}}},
        "$o": {".validate": False}
      }
    }


def mid_write(create, delete):
    return "auth != null && ((!data.exists() && newData.exists() && (" + create + ")) || (data.exists() && !newData.exists() && (" + delete + ")))"

PIN = {".validate": "newData.hasChildren(['t','by'])", "id": {".validate": S(60)}, "t": {".validate": S(600)}, "n": {".validate": S(30)}, "by": {".validate": S(128)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}
pt = {}
pt["users"] = {
  ".read": "auth != null", ".indexOn": ["nameKey", "online"],
  "$uid": {
    ".write": "auth != null && (auth.uid === $uid || " + ADM + ")",
    ".validate": "newData.hasChildren(['name','nameKey','ts'])",
    "name": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 30"},
    "nameKey": {".validate": "newData.isString() && newData.val().length <= 30"},
    "photo": {".validate": "newData.isString() && newData.val().length <= 60000"}, "presence": {".validate": "newData.val() === 'auto' || newData.val() === 'away' || newData.val() === 'dnd' || newData.val() === 'invisible'"}, "bio": {".validate": S(120)}, "status": {".validate": S(40)},
    "accent": {".validate": "newData.isString() && (newData.val() === 'purple' || newData.val() === 'yellow')"},
    "hidden": {".validate": "newData.isBoolean()"}, "online": {".validate": "newData.isBoolean()"},
    "last": {".validate": "newData.isNumber()"}, "ts": {".validate": "newData.isNumber()"},
    "plus": {".validate": "newData.isBoolean()"}, "rcpt": {".validate": "newData.isBoolean()"}, "$o": {".validate": False}
  }
}
pt["mine"] = {"$uid": {".read": "auth != null && auth.uid === $uid", "$sid": {".write": "auth != null && (auth.uid === $uid || (!newData.exists() && "+mod("$sid")+"))", ".validate": "newData.val() === true"}}}
pt["mineOpen"] = {"$uid": {".read": "auth != null && auth.uid === $uid", "$oid": {".write": "auth != null && (auth.uid === $uid || (!newData.exists() && root.child('pt/open/'+$oid+'/owner').val() === auth.uid))", ".validate": "newData.val() === true"}}}
pt["spaces"] = {
  ".read": ADM,
  "$sid": {
    ".read": "auth != null && ("+mem("$sid")+")",
    ".write": f"auth != null && {NB} && (!data.exists() ? newData.child('owner').val() === auth.uid : (!newData.exists() ? (({role('$sid')} === 'owner' && {RECENT}) || {ADM}) : ({mod('$sid')} || {ADM})))",
    ".validate": "newData.hasChildren(['name','owner','code','ts']) && newData.child('owner').val() === (data.exists() ? data.child('owner').val() : auth.uid) && newData.child('ts').val() === (data.exists() ? data.child('ts').val() : now)",
    "name": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 40"},
    "desc": {".validate": S(200)}, "notice": {".validate": S(500)},
    "icon": {".validate": S(8)}, "color": {".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)"},
    "owner": {".validate": S(128)}, "ts": {".validate": "newData.isNumber()"},
    "code": {".validate": "newData.isString() && newData.val().matches(/^[A-Z0-9]{6,12}$/)"},
    "$o": {".validate": False}
  }
}
_mnew = mod("newData.child('sid').val()")
_mold = mod("data.child('sid').val()")
_CODE_RE = "$code.matches(/^[A-Z0-9]{6,12}$/)"
pt["codes"] = {"$code": {
  ".read": "auth != null",
  ".write": "auth != null && " + NB + " && " + _CODE_RE + " && (!data.exists() ? " + _mnew + " : (" + _mold + " || " + ADM + "))",
  ".validate": "newData.hasChildren(['sid','name'])",
  "sid": {".validate": S(80)}, "name": {".validate": S(40)}, "icon": {".validate": S(8)}, "color": {".validate": S(9)}, "$o": {".validate": False}}}
pt["members"] = {"$sid": {
  ".read": "auth != null && (" + mem("$sid") + " || " + ADM + ")",
  ".indexOn": ["ts"],
  "$uid": {
    ".write": "auth != null && ((" + NB + " && auth.uid === $uid && !data.exists() && newData.child('role').val() === 'member' && newData.child('code').val() === root.child('pt/spaces/'+$sid+'/code').val())"
      " || (auth.uid === $uid && !data.exists() && newData.child('role').val() === 'owner' && root.child('pt/spaces/'+$sid+'/owner').val() === auth.uid)"
      " || (auth.uid === $uid && !newData.exists() && data.child('role').val() !== 'owner')"
      " || (auth.uid === $uid && !newData.exists() && !root.child('pt/spaces/'+$sid).exists())"
      " || (auth.uid === $uid && data.exists() && newData.exists() && newData.child('role').val() === data.child('role').val() && newData.child('star').val() === data.child('star').val())"
      " || (data.exists() && " + mod("$sid") + " && data.child('role').val() !== 'owner' && newData.child('role').val() !== 'owner' && (" + role("$sid") + " === 'owner' || newData.child('role').val() !== 'admin'))"
      " || (!newData.exists() && " + ADM + "))",
    ".validate": "newData.hasChildren(['role','ts'])",
    "role": {".validate": "newData.val() === 'owner' || newData.val() === 'admin' || newData.val() === 'member'"},
    "star": {".validate": "newData.isBoolean()"}, "code": {".validate": S(12)}, "nick": {".validate": S(30)},
    "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}}
pt["channels"] = {"$sid": {
  ".read": "auth != null && (" + mem("$sid") + " || " + ADM + ")",
  ".write": "auth != null && !newData.exists() && (" + role("$sid") + " === 'owner' || " + ADM + ")",
  "$cid": {
    ".write": f"auth != null && {NB} && ({mod('$sid')} || {ADM})",
    ".validate": "newData.hasChildren(['name','kind','ts'])",
    "name": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 30"},
    "desc": {".validate": S(120)},
    "kind": {".validate": "newData.val() === 'text' || newData.val() === 'announce'"},
    "ts": {".validate": "newData.isNumber()"}, "ord": {".validate": "newData.isNumber()"},
    "pin": PIN,
    "last": {".write": f"auth != null && {NB} && {mem('$sid')}", ".validate": "newData.hasChildren(['u','ts'])",
             "u": {".validate": S(128)}, "n": {".validate": S(30)}, "t": {".validate": S(80)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}},
    "$o": {".validate": False}}}}
CM_MEM = "auth != null && (" + mem("$sid") + " || " + ADM + ")"
# 채널 메시지: cm/$sid/$cid/$mid
inner = msg_node("auth != null && " + mem("$sid"), "", "")
inner["$mid"][".write"] = mid_write(f"{NB} && {mem('$sid')} && (root.child('pt/channels/'+$sid+'/'+$cid+'/kind').val() !== 'announce' || {mod('$sid')})", f"{ADM} || data.child('u').val() === auth.uid || {mod('$sid')}")
inner["$mid"]["rx"]["$emoji"]["$uid"][".write"] = "auth != null && auth.uid === $uid && " + mem("$sid")
inner[".read"] = "auth != null && (" + mem("$sid") + " || " + ADM + ")"
inner[".write"] = "auth != null && !newData.exists() && (" + mod("$sid") + " || " + ADM + ")"
pt["cm"] = {"$sid": {".read": "auth != null && (" + ADM + ")", "$cid": inner}}
# 오픈채팅
pt["open"] = {
  ".read": "auth != null", ".indexOn": ["ts"],
  "$oid": {
    ".write": f"auth != null && {NB} && (!data.exists() ? newData.child('owner').val() === auth.uid : (!newData.exists() ? ((data.child('owner').val() === auth.uid && {RECENT}) || {ADM}) : (data.child('owner').val() === auth.uid || {ADM})))",
    ".validate": "newData.hasChildren(['name','owner','ts']) && newData.child('owner').val() === (data.exists() ? data.child('owner').val() : auth.uid) && newData.child('ts').val() === (data.exists() ? data.child('ts').val() : now)",
    "name": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 40"},
    "desc": {".validate": S(200)}, "tags": {".validate": S(80)}, "icon": {".validate": S(8)},
    "color": {".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)"},
    "owner": {".validate": S(128)}, "ts": {".validate": "newData.isNumber()"}, "locked": {".validate": "newData.isBoolean()"}, "pin": PIN,
    "last": {".write": f"auth != null && {NB} && !root.child('pt/obans/'+$oid+'/'+auth.uid).exists()", ".validate": "newData.hasChildren(['u','ts'])",
             "u": {".validate": S(128)}, "n": {".validate": S(30)}, "t": {".validate": S(80)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}},
    "$o": {".validate": False}}}
OOK = "!root.child('pt/obans/'+$oid+'/'+auth.uid).exists()"
om_inner = msg_node("auth != null && " + OOK, "", "")
om_inner["$mid"][".write"] = mid_write(f"{NB} && {OOK}", f"{ADM} || data.child('u').val() === auth.uid || root.child('pt/open/'+$oid+'/owner').val() === auth.uid")
om_inner["$mid"]["rx"]["$emoji"]["$uid"][".write"] = "auth != null && auth.uid === $uid && " + OOK
om_inner[".write"] = "auth != null && !newData.exists() && (root.child('pt/open/'+$oid+'/owner').val() === auth.uid || " + ADM + ")"
pt["om"] = {"$oid": om_inner}
pt["openMembers"] = {"$oid": {".read": "auth != null", ".write": "auth != null && !newData.exists() && (root.child('pt/open/'+$oid+'/owner').val() === auth.uid || " + ADM + ")", "$uid": {
    ".write": f"auth != null && ((auth.uid === $uid && {NB} && !root.child('pt/obans/'+$oid+'/'+auth.uid).exists()) || root.child('pt/open/'+$oid+'/owner').val() === auth.uid || {ADM})",
    ".validate": "newData.hasChildren(['ts'])", "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}}
pt["obans"] = {"$oid": {".read": f"auth != null && (root.child('pt/open/'+$oid+'/owner').val() === auth.uid || {ADM})", ".write": f"auth != null && (root.child('pt/open/'+$oid+'/owner').val() === auth.uid || {ADM})",
   "$uid": {".read": "auth != null && auth.uid === $uid", ".write": f"auth != null && (root.child('pt/open/'+$oid+'/owner').val() === auth.uid || {ADM})", ".validate": "newData.val() === true || newData.isNumber()"}}}
# 1:1
PAIR_IN = "($pair.beginsWith(auth.uid+'~') || $pair.endsWith('~'+auth.uid))"
OTHER = "$pair.replace(auth.uid,'').replace('~','')"
dm_inner = msg_node("auth != null && " + PAIR_IN, "", "")
dm_inner.pop(".read")
dm_inner["$mid"][".write"] = mid_write(f"{NB} && {PAIR_IN} && !root.child('pt/blocks/'+{OTHER}+'/'+auth.uid).exists()", f"{ADM} || data.child('u').val() === auth.uid")
dm_inner["$mid"]["rx"]["$emoji"]["$uid"][".write"] = "auth != null && auth.uid === $uid && " + PAIR_IN
pt["dm"] = {"$pair": {".read": "auth != null && " + PAIR_IN, **dm_inner}}
pt["dms"] = {"$uid": {".read": "auth != null && auth.uid === $uid", "$other": {
    ".write": f"auth != null && {NB} && (auth.uid === $uid || auth.uid === $other)", ".validate": "newData.hasChildren(['u','ts'])",
    "u": {".validate": S(128)}, "n": {".validate": S(30)}, "t": {".validate": S(80)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}}
pt["reads"] = {"$uid": {".read": "auth != null && auth.uid === $uid", ".write": "auth != null && auth.uid === $uid", "$k": {".validate": "newData.isNumber()"}}}
pt["friends"] = {"$uid": {".read": "auth != null && auth.uid === $uid", ".write": "auth != null && auth.uid === $uid", "$f": {".validate": "newData.val() === true"}}}
pt["blocks"] = {"$uid": {".read": "auth != null && auth.uid === $uid", ".write": "auth != null && auth.uid === $uid", "$b": {".validate": "newData.val() === true"}}}
pt["typing"] = {"$room": {".read": "auth != null", "$uid": {".write": "auth != null && auth.uid === $uid", ".validate": "newData.isNumber()"}}}
def call_node(member_expr):
    mem_w = member_expr + " && " + NB
    def per_user(extra_validate, fields, slot=False):
        node = {".read": member_expr, "$uid": {".write": mem_w + " && auth.uid === $uid", ".validate": extra_validate}}
        node["$uid"].update(fields); node["$uid"]["$o"] = {".validate": False}
        return node
    NUM = {".validate": "newData.isNumber()"}
    return {
      "info": {".read": member_expr, ".write": mem_w, ".validate": "newData.hasChildren(['by','kind','ts'])",
               "by": {".validate": S(128)}, "n": {".validate": S(30)}, "kind": {".validate": "newData.val() === 'voice' || newData.val() === 'video'"},
               "ts": NUM, "title": {".validate": S(60)}, "$o": {".validate": False}},
      "peers": {".read": member_expr, "$uid": {".write": mem_w + " && auth.uid === $uid", ".validate": "newData.hasChildren(['ts'])",
               "ts": NUM, "n": {".validate": S(30)}, "mic": {".validate": "newData.isBoolean()"}, "cam": {".validate": "newData.isBoolean()"}, "scr": {".validate": "newData.isBoolean()"},
               "hold": {".validate": "newData.isBoolean()"}, "rec": {".validate": "newData.isBoolean()"}, "cc": {".validate": "newData.isBoolean()"}, "$o": {".validate": False}}},
      # 소리 조각: au/{uid}/{0..7} = { q, d(μ-law base64), r, ts }
      "au": {".read": member_expr, "$uid": {".write": mem_w + " && auth.uid === $uid", "$slot": {".validate": "$slot.matches(/^[0-7]$/) && newData.hasChildren(['q','d','ts'])",
               "q": NUM, "d": {".validate": S(16000)}, "r": NUM, "ts": NUM, "$o": {".validate": False}}}},
      # 영상 한 장: vi/{uid} = { d(JPEG base64), w, h, ts }
      "vi": per_user("newData.hasChildren(['d','ts'])", {"d": {".validate": S(80000)}, "w": NUM, "h": NUM, "ts": NUM}),
      # 키패드 · 반응: ev/{uid} = { k, v, ts }
      "ev": per_user("newData.hasChildren(['k','v','ts'])", {"k": {".validate": S(12)}, "v": {".validate": S(40)}, "ts": NUM}),
      # 통화 자막: cap/{uid} = { t, f, ts }
      "cap": per_user("newData.hasChildren(['t','ts'])", {"t": {".validate": S(200)}, "f": {".validate": "newData.isBoolean()"}, "ts": NUM}),
      "$o": {".validate": False}
    }
GM = "auth != null && root.child('pt/gm/'+$gid+'/'+auth.uid).exists()"
pt["calls"] = {
  "dm": {"$pair": call_node("auth != null && " + PAIR_IN)},
  "ch": {"$sid": {"$cid": call_node("auth != null && " + mem("$sid"))}},
  "gr": {"$gid": call_node(GM)}
}
pt["ring"] = {"$uid": {".read": "auth != null && auth.uid === $uid", "$key": {
    ".write": "auth != null && " + NB + " && ((auth.uid === $uid) || (!root.child('pt/blocks/'+$uid+'/'+auth.uid).exists() && newData.child('from').val() === auth.uid) || (!newData.exists() && (!data.exists() || data.child('from').val() === auth.uid || " + ADM + ")))",
    ".validate": "newData.hasChildren(['from','kind','ts'])", "from": {".validate": S(128)}, "n": {".validate": S(30)},
    "kind": {".validate": "newData.val() === 'voice' || newData.val() === 'video'"}, "type": {".validate": "newData.val() === 'dm' || newData.val() === 'gr'"},
    "id": {".validate": S(160)}, "title": {".validate": S(60)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}}
# 그룹채팅
GM_ROLE = "root.child('pt/gm/'+$gid+'/'+auth.uid+'/role').val()"
GM_MOD = "(" + GM_ROLE + " === 'owner' || " + GM_ROLE + " === 'admin')"
pt["groups"] = {
  ".read": ADM,
  "$gid": {
    ".read": GM,
    ".write": "auth != null && " + NB + " && (!data.exists() ? newData.child('owner').val() === auth.uid : (!newData.exists() ? ((" + GM_ROLE + " === 'owner' && " + RECENT + ") || " + ADM + ") : (" + GM_MOD + " || " + ADM + ")))",
    ".validate": "newData.hasChildren(['name','owner','ts']) && newData.child('owner').val() === (data.exists() ? data.child('owner').val() : auth.uid) && newData.child('ts').val() === (data.exists() ? data.child('ts').val() : now)",
    "name": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 40"},
    "desc": {".validate": S(200)}, "icon": {".validate": S(8)}, "color": {".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)"},
    "owner": {".validate": S(128)}, "ts": {".validate": "newData.isNumber()"}, "pin": PIN,
    "last": {".write": "auth != null && " + NB + " && " + GM.replace("auth != null && ","",1), ".validate": "newData.hasChildren(['u','ts'])",
             "u": {".validate": S(128)}, "n": {".validate": S(30)}, "t": {".validate": S(80)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}},
    "$o": {".validate": False}}}
pt["gm"] = {"$gid": {".read": "auth != null && (root.child('pt/gm/'+$gid+'/'+auth.uid).exists() || " + ADM + ")", "$uid": {
    ".write": "auth != null && ((auth.uid === $uid && !data.exists() && newData.child('role').val() === 'owner' && root.child('pt/groups/'+$gid+'/owner').val() === auth.uid)"
      " || (!data.exists() && " + NB + " && root.child('pt/gm/'+$gid+'/'+auth.uid).exists() && newData.child('role').val() === 'member' && !root.child('pt/blocks/'+$uid+'/'+auth.uid).exists() && !root.child('pt/noinvite/'+$uid+'/'+$gid).exists())"
      " || (auth.uid === $uid && !newData.exists() && data.child('role').val() !== 'owner')"
      " || (auth.uid === $uid && !newData.exists() && !root.child('pt/groups/'+$gid).exists())"
      " || (data.exists() && " + GM_MOD + " && data.child('role').val() !== 'owner' && newData.child('role').val() !== 'owner' && (" + GM_ROLE + " === 'owner' || newData.child('role').val() !== 'admin'))"
      " || (!newData.exists() && " + ADM + "))",
    ".validate": "newData.hasChildren(['role','ts'])",
    "role": {".validate": "newData.val() === 'owner' || newData.val() === 'admin' || newData.val() === 'member'"},
    "by": {".validate": S(128)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}}
pt["mineG"] = {"$uid": {".read": "auth != null && auth.uid === $uid", "$gid": {".write": "auth != null && (auth.uid === $uid || root.child('pt/gm/'+$gid+'/'+auth.uid).exists())", ".validate": "newData.val() === true"}}}
gmsg_inner = msg_node(GM, "", "")
gmsg_inner.pop(".read")
gmsg_inner["$mid"][".write"] = mid_write(NB + " && " + GM.replace("auth != null && ","",1), ADM + " || data.child('u').val() === auth.uid || " + GM_MOD)
gmsg_inner["$mid"]["rx"]["$emoji"]["$uid"][".write"] = "auth != null && auth.uid === $uid && " + GM.replace("auth != null && ","",1)
pt["gmsg"] = {"$gid": {".read": GM, ".write": "auth != null && !newData.exists() && (" + GM_ROLE + " === 'owner' || " + ADM + ")", **gmsg_inner}}
# 읽음 표시: rr/{dm|gr|ch}/…/{uid} = 마지막으로 읽은 시각 (방 참여자끼리 볼 수 있어요) · readkeys/{내uid}/{방키} = 마지막으로 읽은 메시지 키 (안 읽은 개수 계산용, 본인만)
def rr_node(member_expr):
    mem_in = member_expr.replace("auth != null && ", "", 1)
    return {".read": member_expr, "$uid": {".write": "auth != null && " + NB + " && auth.uid === $uid && " + mem_in, ".validate": "newData.isNumber()"}}
pt["rr"] = {"dm": {"$pair": rr_node("auth != null && " + PAIR_IN)}, "gr": {"$gid": rr_node(GM)}, "ch": {"$sid": {"$cid": rr_node("auth != null && " + mem("$sid"))}}}
pt["readkeys"] = {"$uid": {".read": "auth != null && auth.uid === $uid", ".write": "auth != null && auth.uid === $uid", "$k": {".validate": "newData.isString() && newData.val().length <= 80"}}}
# 멤버십 직접 부여(PAL 관리자만): grants/{uid} = { ts, by, n(이름 기록), note, until? } — 본인은 읽기만
pt["grants"] = {".read": ADM, "$uid": {".read": "auth != null && auth.uid === $uid", ".write": ADM, ".validate": "newData.hasChildren(['ts','by'])",
    "ts": {".validate": "newData.isNumber()"}, "by": {".validate": S(128)}, "n": {".validate": S(30)}, "note": {".validate": S(80)}, "until": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}
pt["noinvite"] = {"$uid": {".read": "auth != null && auth.uid === $uid", ".write": "auth != null && auth.uid === $uid", "$gid": {".validate": "newData.hasChildren(['ts'])", "n": {".validate": S(40)}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}}
pt["hid"] = {"$uid": {".read": "auth != null && auth.uid === $uid", ".write": "auth != null && auth.uid === $uid", "$k": {".validate": "newData.isNumber()"}}}
def board_node(member_expr, mod_expr):
    mem_in = member_expr.replace("auth != null && ", "", 1)
    author = "data.child('u').val() === auth.uid"
    return {
      ".read": member_expr, ".indexOn": ["ts"],
      "$pid": {
        ".write": mid_write(NB + " && " + mem_in, ADM + " || " + author + " || " + mod_expr),
        ".validate": "newData.hasChildren(['u','n','t','ts']) && newData.child('u').val() === (data.exists() ? data.child('u').val() : auth.uid) && newData.child('ts').val() === (data.exists() ? data.child('ts').val() : now) && (data.exists() || !newData.child('co').exists())",
        "u": {".validate": S(128)}, "n": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 30"}, "ts": {".validate": "newData.isNumber()"},
        "t": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 80", ".write": "auth != null && " + NB + " && data.exists() && newData.exists() && data.parent().child('u').val() === auth.uid && " + mem_in},
        "b": {".validate": S(3000), ".write": "auth != null && " + NB + " && data.exists() && newData.exists() && data.parent().child('u').val() === auth.uid && " + mem_in},
        "ed": {".validate": "newData.isNumber()", ".write": "auth != null && data.parent().child('u').val() === auth.uid && " + mem_in},
        "pin": {".validate": "newData.isBoolean()", ".write": "auth != null && newData.exists() && (" + mod_expr + ")"},
        "co": {"$cid": {
          ".write": "auth != null && ((!data.exists() && newData.exists() && " + NB + " && " + mem_in + ") || (data.exists() && !newData.exists() && (" + ADM + " || data.child('u').val() === auth.uid || " + mod_expr + ")))",
          ".validate": "newData.hasChildren(['u','n','t','ts']) && newData.child('u').val() === auth.uid && newData.child('ts').val() === now",
          "u": {".validate": S(128)}, "n": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 30"}, "t": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 400"}, "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}},
        "$o": {".validate": False}
      }
    }
OPEN_OWNER = "root.child('pt/open/'+$oid+'/owner').val() === auth.uid"
pt["bd"] = {
  "ch": {"$sid": {"$cid": board_node("auth != null && " + mem("$sid"), mod("$sid"))}},
  "gr": {"$gid": board_node(GM, GM_MOD)},
  "op": {"$oid": board_node("auth != null && !root.child('pt/obans/'+$oid+'/'+auth.uid).exists()", OPEN_OWNER)},
  "dm": {"$pair": board_node("auth != null && " + PAIR_IN, "false")}
}
pt["bd"]["ch"]["$sid"][".write"] = "auth != null && !newData.exists() && " + ADM
pt["bd"]["ch"]["$sid"]["$cid"][".write"] = "auth != null && !newData.exists() && (" + mod("$sid") + " || " + ADM + ")"
pt["bd"]["gr"]["$gid"][".write"] = "auth != null && !newData.exists() && ((" + GM_ROLE + " === 'owner') || " + ADM + ")"
pt["bd"]["op"]["$oid"][".write"] = "auth != null && !newData.exists() && (" + OPEN_OWNER + " || " + ADM + ")"
pt["cm"]["$sid"][".write"] = "auth != null && !newData.exists() && " + ADM
pt["members"]["$sid"][".write"] = "auth != null && !newData.exists() && " + ADM
pt["gm"]["$gid"][".write"] = "auth != null && !newData.exists() && " + ADM
pt["typing"]["$room"][".write"] = "auth != null && !newData.exists() && " + ADM
pt["bans"] = {".read": ADM, "$uid": {".read": "auth != null && auth.uid === $uid", ".write": ADM, ".validate": "newData.hasChildren(['ts'])", "ts": {".validate": "newData.isNumber()"}, "until": {".validate": "newData.isNumber()"}, "reason": {".validate": S(200)}, "by": {".validate": S(128)}, "$o": {".validate": False}}}
pt["reports"] = {".read": ADM, ".indexOn": ["ts", "st"], "$id": {
    ".write": f"auth != null && (!data.exists() ? newData.child('by').val() === auth.uid : {ADM})",
    ".validate": "newData.hasChildren(['by','kind','ts'])",
    "by": {".validate": S(128)}, "byName": {".validate": S(30)}, "kind": {".validate": "newData.val() === 'channel' || newData.val() === 'open' || newData.val() === 'dm' || newData.val() === 'user'"},
    "ref": {".validate": S(240)}, "mid": {".validate": S(60)}, "u": {".validate": S(128)}, "n": {".validate": S(30)}, "text": {".validate": S(600)},
    "why": {".validate": S(300)}, "ts": {".validate": "newData.isNumber()"}, "st": {".validate": "newData.val() === 'new' || newData.val() === 'done'"}, "note": {".validate": S(300)}, "$o": {".validate": False}}}
pt["site"] = {"pub": {".read": True, ".write": ADM}, "stats": {".read": ADM, ".write": ADM}}
pt["audit"] = {".read": ADM, ".indexOn": ["ts"], "$id": {".write": ADM, ".validate": "newData.hasChildren(['by','act','ts'])"}}

# ======================================================================
# 방 권한 체계: 소유자 · 관리자 · 등급(roles) · 방 설정(cfg) — 공간(sp) · 그룹(gr) · 오픈채팅(op) 공통
#   {방}/cfg/{notice,poll,board,invite,media,call,post} = 'all'(모두) | 'mod'(권한 있는 사람만)   (소유자만 바꿈)
#   {방}/roles/r0..r7 = { n 이름, c 색, p:{notice,poll,board,invite,media,call,post,kick,ban,mute,delmsg,channels,manage: true} }   (소유자만 바꿈)
#   멤버 기록의 rid = 그 사람의 등급(r0..r7), role='admin' 은 기본 관리자(모든 권한)
# ======================================================================
PERMS = ['notice', 'poll', 'board', 'invite', 'media', 'call', 'post', 'kick', 'ban', 'mute', 'delmsg', 'channels', 'manage']
CFGKEYS = ['notice', 'poll', 'board', 'invite', 'media', 'call', 'post']
class KC:
    def __init__(s, kind, ID):
        s.kind, s.ID = kind, ID
        s.base = {'sp': "'pt/spaces/'+" + ID, 'gr': "'pt/groups/'+" + ID, 'op': "'pt/open/'+" + ID}[kind]
        s.memn = {'sp': "'pt/members/'+" + ID + "+'/'+auth.uid", 'gr': "'pt/gm/'+" + ID + "+'/'+auth.uid", 'op': "'pt/openMembers/'+" + ID + "+'/'+auth.uid"}[kind]
        s.owner = ("root.child(" + s.base + "+'/owner').val() === auth.uid") if kind == 'op' else ("root.child(" + s.memn + "+'/role').val() === 'owner'")
        s.admin = "root.child(" + s.memn + "+'/role').val() === 'admin'"
        s.member = "true" if kind == 'op' else "root.child(" + s.memn + ").exists()"
    def perm(s, p):
        return "(" + s.owner + " || " + s.admin + " || (root.child(" + s.memn + "+'/rid').exists() && root.child(" + s.base + "+'/roles/'+root.child(" + s.memn + "+'/rid').val()+'/p/" + p + "').val() === true))"
    def can(s, p, all_default):
        cfg = "root.child(" + s.base + "+'/cfg/" + p + "').val()"
        allow = (cfg + " !== 'mod'") if all_default else (cfg + " === 'all'")
        return "((" + s.member + " && " + allow + ") || " + s.perm(p) + ")"
    def mgr(s): return "(" + s.owner + " || " + s.admin + " || root.child(" + s.memn + "+'/rid').exists())"
    def muted_ok(s):
        mp = "'pt/mute/" + s.kind + "/'+" + s.ID + "+'/'+auth.uid"
        return "(!root.child(" + mp + ").exists() || root.child(" + mp + "+'/until').val() < now)"
    def media_ok(s): return "((!newData.child('img').exists() && !newData.child('file').exists()) || " + s.can('media', True) + ")"
    def poll_ok(s): return "(!newData.child('po').exists() || " + s.can('poll', True) + ")"
SP, GR, OP = KC('sp', '$sid'), KC('gr', '$gid'), KC('op', '$oid')
YN = {".validate": "newData.isBoolean()"}
def cfg_node(kc):
    n = {k: {".validate": "newData.val() === 'all' || newData.val() === 'mod'"} for k in CFGKEYS}
    n[".write"] = "auth != null && " + NB + " && " + kc.owner; n["$o"] = {".validate": False}; return n
def roles_node(kc):
    pn = {k: YN for k in PERMS}; pn["$o"] = {".validate": False}
    return {".write": "auth != null && " + NB + " && " + kc.owner, "$rid": {".validate": "$rid.matches(/^r[0-7]$/) && newData.hasChildren(['n'])",
            "n": {".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 20"}, "c": {".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)"}, "p": pn, "$o": {".validate": False}}}
def own_write(kc, create, delete_expr):  # 방 문서 자체: 만들기 · 삭제만 (수정은 칸마다 따로)
    return "auth != null && " + NB + " && (!data.exists() ? (" + create + ") : (!newData.exists() && (" + delete_expr + ")))"
def child_w(kc, perm_name): return "auth != null && " + NB + " && " + kc.perm(perm_name)
RID = {".validate": "newData.isString() && newData.val().matches(/^r[0-7]$/)"}
def mid_create(kc, base_cond): return base_cond + " && " + kc.muted_ok() + " && " + kc.media_ok() + " && " + kc.poll_ok()
import copy
def pin_node(kc, can_expr):
    n = copy.deepcopy(PIN); n[".write"] = "auth != null && " + NB + " && " + can_expr; return n

# ---- 공간 ----
sp = pt["spaces"]["$sid"]
sp[".write"] = own_write(SP, "newData.child('owner').val() === auth.uid", "(" + SP.owner + " && " + RECENT + ") || " + ADM)
for k in ['name', 'desc', 'icon', 'color', 'code']: sp[k][".write"] = child_w(SP, 'manage')
sp["notice"][".write"] = child_w(SP, 'notice'); sp["cfg"] = cfg_node(SP); sp["roles"] = roles_node(SP)
pt["codes"]["$code"][".write"] = "auth != null && " + NB + " && " + _CODE_RE + " && (!data.exists() ? " + KC('sp', "newData.child('sid').val()").perm('manage') + " : (" + KC('sp', "data.child('sid').val()").perm('manage') + " || " + ADM + "))"
mb = pt["members"]["$sid"]["$uid"]
mb[".write"] = ("auth != null && ((" + NB + " && auth.uid === $uid && !data.exists() && newData.child('role').val() === 'member' && !newData.child('rid').exists() && newData.child('code').val() === root.child('pt/spaces/'+$sid+'/code').val() && !root.child('pt/ban/sp/'+$sid+'/'+auth.uid).exists())"
  " || (auth.uid === $uid && !data.exists() && newData.child('role').val() === 'owner' && root.child('pt/spaces/'+$sid+'/owner').val() === auth.uid)"
  " || (auth.uid === $uid && !newData.exists() && data.child('role').val() !== 'owner')"
  " || (auth.uid === $uid && !newData.exists() && !root.child('pt/spaces/'+$sid).exists())"
  " || (auth.uid === $uid && data.exists() && newData.exists() && newData.child('role').val() === data.child('role').val() && newData.child('star').val() === data.child('star').val() && newData.child('rid').val() === data.child('rid').val())"
  " || (data.exists() && !newData.exists() && data.child('role').val() !== 'owner' && (" + SP.owner + " || (" + SP.perm('kick') + " && data.child('role').val() === 'member' && !data.child('rid').exists())))"
  " || (data.exists() && newData.exists() && auth.uid !== $uid && " + SP.owner + " && data.child('role').val() !== 'owner' && newData.child('role').val() !== 'owner')"
  " || (data.exists() && newData.exists() && auth.uid !== $uid && " + SP.perm('manage') + " && data.child('role').val() !== 'owner' && newData.child('role').val() === data.child('role').val() && newData.child('rid').val() === data.child('rid').val())"
  " || (!newData.exists() && " + ADM + "))")
mb["rid"] = RID
pt["mine"]["$uid"]["$sid"][".write"] = "auth != null && (auth.uid === $uid || (!newData.exists() && " + SP.perm('kick') + "))"
ch_ = pt["channels"]["$sid"]["$cid"]; ch_[".write"] = child_w(SP, 'channels'); ch_["pin"] = pin_node(SP, SP.can('notice', False))
cmc = pt["cm"]["$sid"]["$cid"]
cmc[".write"] = "auth != null && !newData.exists() && (" + SP.perm('channels') + " || " + ADM + ")"
cmc["$mid"][".write"] = mid_write(mid_create(SP, NB + " && " + mem("$sid") + " && (root.child('pt/channels/'+$sid+'/'+$cid+'/kind').val() !== 'announce' || " + SP.perm('notice') + ")"), ADM + " || data.child('u').val() === auth.uid || " + SP.perm('delmsg'))
bdc = pt["bd"]["ch"]["$sid"]["$cid"]
bdc[".write"] = "auth != null && !newData.exists() && (" + SP.perm('channels') + " || " + ADM + ")"
bdc["$pid"][".write"] = mid_write(NB + " && " + mem("$sid") + " && " + SP.can('board', True), ADM + " || data.child('u').val() === auth.uid || " + SP.perm('delmsg'))
bdc["$pid"]["pin"][".write"] = "auth != null && newData.exists() && " + SP.perm('notice')
bdc["$pid"]["co"]["$cid"][".write"] = "auth != null && ((!data.exists() && newData.exists() && " + NB + " && " + mem("$sid") + ") || (data.exists() && !newData.exists() && (" + ADM + " || data.child('u').val() === auth.uid || " + SP.perm('delmsg') + ")))"
pt["calls"]["ch"]["$sid"]["$cid"]["info"][".write"] = "auth != null && " + mem("$sid") + " && " + NB + " && " + SP.can('call', True)

# ---- 그룹 ----
gp = pt["groups"]["$gid"]
gp[".write"] = own_write(GR, "newData.child('owner').val() === auth.uid", "(" + GR.owner + " && " + RECENT + ") || " + ADM)
for k in ['name', 'desc', 'icon', 'color']: gp[k][".write"] = child_w(GR, 'manage')
gp["pin"] = pin_node(GR, GR.can('notice', False)); gp["cfg"] = cfg_node(GR); gp["roles"] = roles_node(GR)
gm_ = pt["gm"]["$gid"]["$uid"]
gm_[".write"] = ("auth != null && ((auth.uid === $uid && !data.exists() && newData.child('role').val() === 'owner' && root.child('pt/groups/'+$gid+'/owner').val() === auth.uid)"
  " || (!data.exists() && " + NB + " && " + GR.can('invite', True) + " && newData.child('role').val() === 'member' && !newData.child('rid').exists() && !root.child('pt/blocks/'+$uid+'/'+auth.uid).exists() && !root.child('pt/noinvite/'+$uid+'/'+$gid).exists() && !root.child('pt/ban/gr/'+$gid+'/'+$uid).exists())"
  " || (auth.uid === $uid && !newData.exists() && data.child('role').val() !== 'owner')"
  " || (auth.uid === $uid && !newData.exists() && !root.child('pt/groups/'+$gid).exists())"
  " || (data.exists() && !newData.exists() && auth.uid !== $uid && data.child('role').val() !== 'owner' && (" + GR.owner + " || (" + GR.perm('kick') + " && data.child('role').val() === 'member' && !data.child('rid').exists())))"
  " || (data.exists() && newData.exists() && auth.uid !== $uid && " + GR.owner + " && data.child('role').val() !== 'owner' && newData.child('role').val() !== 'owner')"
  " || (!newData.exists() && " + ADM + "))")
gm_["rid"] = RID
gmm = pt["gmsg"]["$gid"]
gmm[".write"] = "auth != null && !newData.exists() && (" + GR.owner + " || " + ADM + ")"
gmm["$mid"][".write"] = mid_write(mid_create(GR, NB + " && " + GM.replace("auth != null && ", "", 1) + " && " + GR.can('post', True)), ADM + " || data.child('u').val() === auth.uid || " + GR.perm('delmsg'))
bdg = pt["bd"]["gr"]["$gid"]
bdg[".write"] = "auth != null && !newData.exists() && (" + GR.owner + " || " + ADM + ")"
bdg["$pid"][".write"] = mid_write(NB + " && " + GM.replace("auth != null && ", "", 1) + " && " + GR.can('board', True), ADM + " || data.child('u').val() === auth.uid || " + GR.perm('delmsg'))
bdg["$pid"]["pin"][".write"] = "auth != null && newData.exists() && " + GR.perm('notice')
bdg["$pid"]["co"]["$cid"][".write"] = "auth != null && ((!data.exists() && newData.exists() && " + NB + " && " + GM.replace("auth != null && ", "", 1) + ") || (data.exists() && !newData.exists() && (" + ADM + " || data.child('u').val() === auth.uid || " + GR.perm('delmsg') + ")))"
pt["calls"]["gr"]["$gid"]["info"][".write"] = GM + " && " + NB + " && " + GR.can('call', True)

# ---- 오픈채팅 ----
op = pt["open"]["$oid"]
op[".write"] = own_write(OP, "newData.child('owner').val() === auth.uid", "(" + OP.owner + " && " + RECENT + ") || " + ADM)
for k in ['name', 'desc', 'tags', 'icon', 'color', 'locked']: op[k][".write"] = child_w(OP, 'manage')
op["pin"] = pin_node(OP, OP.can('notice', False)); op["cfg"] = cfg_node(OP); op["roles"] = roles_node(OP)
OOK2 = "!root.child('pt/obans/'+$oid+'/'+auth.uid).exists()"
om_ = pt["openMembers"]["$oid"]["$uid"]
om_[".write"] = ("auth != null && ((" + NB + " && auth.uid === $uid && " + OOK2 + " && !data.exists() && !newData.child('role').exists() && !newData.child('rid').exists())"
  " || (auth.uid === $uid && !newData.exists())"
  " || (data.exists() && !newData.exists() && auth.uid !== $uid && (" + OP.owner + " || (" + OP.perm('kick') + " && data.child('role').val() !== 'admin' && !data.child('rid').exists())))"
  " || (data.exists() && newData.exists() && auth.uid !== $uid && " + OP.owner + ")"
  " || (!newData.exists() && " + ADM + "))")
om_["role"] = {".validate": "newData.val() === 'admin' || newData.val() === 'member'"}; om_["rid"] = RID
omc = pt["om"]["$oid"]
omc[".write"] = "auth != null && !newData.exists() && (" + OP.owner + " || " + ADM + ")"
omc["$mid"][".write"] = mid_write(mid_create(OP, NB + " && " + OOK2 + " && " + OP.can('post', True)), ADM + " || data.child('u').val() === auth.uid || " + OP.perm('delmsg'))
ob = pt["obans"]["$oid"]
ob[".read"] = "auth != null && (" + OP.perm('ban') + " || " + ADM + ")"; ob[".write"] = "auth != null && (" + OP.perm('ban') + " || " + ADM + ")"
bdo = pt["bd"]["op"]["$oid"]
bdo[".write"] = "auth != null && !newData.exists() && (" + OP.owner + " || " + ADM + ")"
bdo["$pid"][".write"] = mid_write(NB + " && " + OOK2 + " && " + OP.can('board', True), ADM + " || data.child('u').val() === auth.uid || " + OP.perm('delmsg'))
bdo["$pid"]["pin"][".write"] = "auth != null && newData.exists() && " + OP.perm('notice')
bdo["$pid"]["co"]["$cid"][".write"] = "auth != null && ((!data.exists() && newData.exists() && " + NB + " && " + OOK2 + ") || (data.exists() && !newData.exists() && (" + ADM + " || data.child('u').val() === auth.uid || " + OP.perm('delmsg') + ")))"
pt["mineOpen"]["$uid"]["$oid"][".write"] = "auth != null && (auth.uid === $uid || (!newData.exists() && (" + OP.perm('kick') + ")))"

# ---- 재진입 차단 · 채팅 금지 · 활동 기록 (공간 sp / 그룹 gr / 오픈채팅 op) ----
def room_trees(kc_of):
    ban = {}; mute = {}; rlog = {}
    for kind in ['sp', 'gr']:
        K = kc_of(kind)
        ban[kind] = {"$id": {".read": "auth != null && " + K.perm('ban'), "$uid": {".read": "auth != null && (auth.uid === $uid || " + K.perm('ban') + ")",
            ".write": "auth != null && " + NB + " && " + K.perm('ban') + " && " + ("root.child('pt/members/'+$id+'/'+$uid+'/role').val() !== 'owner'" if kind == 'sp' else "root.child('pt/gm/'+$id+'/'+$uid+'/role').val() !== 'owner'"),
            ".validate": "newData.hasChildren(['ts','by'])", "ts": {".validate": "newData.isNumber()"}, "by": {".validate": S(128)}, "n": {".validate": S(30)}, "r": {".validate": S(80)}, "$o": {".validate": False}}}}
    for kind in ['sp', 'gr', 'op']:
        K = kc_of(kind)
        not_owner = {"sp": "root.child('pt/members/'+$id+'/'+$uid+'/role').val() !== 'owner'", "gr": "root.child('pt/gm/'+$id+'/'+$uid+'/role').val() !== 'owner'", "op": "root.child('pt/open/'+$id+'/owner').val() !== $uid"}[kind]
        mute[kind] = {"$id": {".read": "auth != null && " + K.perm('mute'), "$uid": {".read": "auth != null && (auth.uid === $uid || " + K.perm('mute') + ")",
            ".write": "auth != null && " + NB + " && " + K.perm('mute') + " && " + not_owner, ".validate": "newData.hasChildren(['until','by'])",
            "until": {".validate": "newData.isNumber()"}, "by": {".validate": S(128)}, "n": {".validate": S(30)}, "$o": {".validate": False}}}}
        rlog[kind] = {"$id": {".read": "auth != null && " + K.mgr(), ".indexOn": ["ts"], "$lid": {".write": "auth != null && " + NB + " && " + K.mgr() + " && newData.child('by').val() === auth.uid", ".validate": "newData.hasChildren(['by','act','ts'])",
            "by": {".validate": S(128)}, "n": {".validate": S(30)}, "act": {".validate": S(40)}, "tg": {".validate": S(128)}, "tn": {".validate": S(30)}, "note": {".validate": S(120)}, "ts": {".validate": "newData.val() === now"}, "$o": {".validate": False}}}}
    return ban, mute, rlog
_kc = {'sp': KC('sp', '$id'), 'gr': KC('gr', '$id'), 'op': KC('op', '$id')}
_ban, _mute, _rlog = room_trees(lambda k: _kc[k])
pt["ban"] = _ban; pt["mute"] = _mute; pt["rlog"] = _rlog

# ---- 프로필 꾸미기 (배경 · 스티커 · 액자 · 문구) : 열람은 로그인 사용자, 쓰기는 본인만 ----
_n = lambda lo, hi: "newData.isNumber() && newData.val() >= %s && newData.val() <= %s" % (lo, hi)
pt["deco"] = {"$uid": {".read": "auth != null", ".write": "auth != null && " + NB + " && (auth.uid === $uid || " + ADM + ")", ".validate": "newData.hasChildren(['ts'])",
    "bg": {".validate": "newData.isString() && newData.val().length <= 24"}, "pat": {".validate": "newData.isString() && newData.val().length <= 24"},
    "frame": {".validate": "newData.isString() && newData.val().length <= 24"},
    "img": {".validate": "newData.isString() && newData.val().length <= 160000 && newData.val().matches(/^data:image\\/(jpeg|png|webp);base64,/)"},
    "ix": {".validate": _n(-50, 150)}, "iy": {".validate": _n(-50, 150)}, "iz": {".validate": _n(0.5, 4)},
    "tag": {".validate": S(40)}, "mu": {"t": {".validate": S(40)}, "a": {".validate": S(40)}, "$o": {".validate": False}},
    "st": {"$i": {".validate": "$i.matches(/^[0-9]{1,2}$/) && newData.hasChildren(['g','x','y'])",
        "g": {".validate": "newData.isString() && newData.val().length <= 20"}, "c": {".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)"},
        "x": {".validate": _n(-10, 110)}, "y": {".validate": _n(-10, 110)}, "s": {".validate": _n(0.3, 4)}, "r": {".validate": _n(-360, 360)}, "$o": {".validate": False}}},
    "ts": {".validate": "newData.isNumber()"}, "$o": {".validate": False}}}

pt["$other"] = {".read": False, ".write": False}

block = {"pt": pt}
txt = json.dumps(block, ensure_ascii=False, indent=2)
inner_txt = txt[txt.index('"pt"'):txt.rindex('}')].rstrip()
inner_txt = "\n".join(("    "+l if l.strip() else l) for l in inner_txt.split("\n"))
s = open(ROOT, encoding='utf8').read()
if '\n    "pt": {' in s:
    # 교체
    a = s.index('\n    "pt": {'); b = s.index('\n    "palmath": {')
    s = s[:a] + "\n" + inner_txt + ",\n" + s[b+1:]
else:
    k = s.index('\n    "palmath": {')
    s = s[:k] + "\n" + inner_txt + "," + s[k:]
open(ROOT, 'w', encoding='utf8').write(s)
json.loads(s); print("ok", len(inner_txt))
