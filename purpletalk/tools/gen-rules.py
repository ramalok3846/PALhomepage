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
