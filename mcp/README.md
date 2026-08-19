# Karant MCP Server

เอกสารนี้เขียนสำหรับคนที่ยังไม่เคยทำ MCP มาก่อน อ่านจากบนลงล่างได้เลย

---

## MCP คืออะไร (สั้นที่สุดที่จะสั้นได้)

**MCP = Model Context Protocol** — มาตรฐานกลางที่ให้ AI เรียกใช้เครื่องมือภายนอกได้

เทียบง่าย ๆ: **MCP คือพอร์ต USB-C ของ AI** ก่อนมี USB-C อุปกรณ์แต่ละยี่ห้อมีสายชาร์จของตัวเอง ก่อนมี MCP ถ้าอยากให้ Claude เข้าถึงข้อมูลคุณต้องเขียนแบบหนึ่ง อยากให้ Cursor เข้าถึงต้องเขียนอีกแบบ ตอนนี้เขียนครั้งเดียวใช้ได้ทุกตัว

ประกอบด้วย 3 ส่วน:

| ส่วน | คืออะไร | ในโปรเจกต์นี้ |
|---|---|---|
| **Host** | โปรแกรมที่ผู้ใช้เปิด | Claude Code, Cursor, Windsurf |
| **Client** | ตัวเชื่อมข้างใน host | host จัดการให้เอง ไม่ต้องเขียน |
| **Server** | โปรแกรมที่ให้เครื่องมือ | **ไฟล์นี้** — `index.mjs` |

Server ให้ได้ 3 อย่าง — **Tools** (ฟังก์ชันที่ AI เรียก) · **Resources** (ข้อมูลที่อ่านได้) · **Prompts** (เทมเพลตสำเร็จรูป) เราใช้แค่ Tools

**การเชื่อมต่อมี 2 แบบ:**
- **stdio** — server รันบนเครื่องผู้ใช้ คุยผ่าน stdin/stdout เหมือนเรียกโปรแกรม CLI ← **ตัวนี้ใช้แบบนี้**
- **HTTP (remote)** — server รันบนคลาวด์ ผู้ใช้ล็อกอินผ่าน OAuth ← ค่อยทำตอนมีลูกค้าจริง

---

## ทำไมเริ่มจาก stdio

เพราะไม่ต้องมี OAuth ไม่ต้อง deploy ไม่ต้องมีโดเมน รันบนเครื่องได้เลยวันนี้ พอมีลูกค้าจ่ายเงินจริงค่อยย้ายไป remote + OAuth ซึ่งเป็นการเปลี่ยน transport ชั้นเดียว **ตัว tools ทั้ง 7 ตัวไม่ต้องแก้เลย**

---

## ติดตั้ง

### 1. ลง dependencies

```bash
cd mcp && npm install
```

### 2. เตรียมฐานข้อมูล

**ไม่ใช้ Docker และไม่ใช้ local stack** — ใช้โปรเจกต์จริงบน supabase.com

```bash
supabase link --project-ref <ref>
supabase db push                              # 0001 → 0038
psql "$DIRECT_URL" -f ../supabase/seed.sql   # เฉพาะโปรเจกต์ dev
```

`DIRECT_URL` ให้ใช้ **session pooler port 5432** ไม่ใช่ transaction pooler 6543

### 3. รับ token

Server ใช้ **token ของผู้ใช้จริง** ไม่ใช่ service role key — เพราะ RLS ต้องทำงาน
service role มี `BYPASSRLS` ดังนั้นถ้าใช้ policy ทั้งหมดจะถูกข้าม และ MCP server
จะกลายเป็นช่องโหว่ที่ใหญ่ที่สุดในระบบ

API URL กับ publishable key อยู่ที่ Dashboard → Project Settings → API

#### วิธีที่ควรใช้ — สร้างเองจากหน้า MCP Integration

เปิดแอป → เมนู **การเชื่อมต่อ MCP** → ตั้งชื่อการเชื่อมต่อ (เช่น "โน้ตบุ๊กที่ทำงาน")
→ กรอกรหัสผ่านของคุณอีกครั้ง → กด **สร้างการเชื่อมต่อ**

คุณจะได้ token รูปแบบ `krnt_v1.…` ซึ่ง **แสดงเพียงครั้งเดียว** คัดลอกไปใส่
`KARANT_MCP_TOKEN` — Karant ไม่ได้เก็บสำเนาที่อ่านย้อนหลังได้ หากทำหาย ให้เพิกถอน
แล้วสร้างใหม่

สามอย่างที่ต่างจาก token แบบเดิม:

- **ไม่หมดอายุ** server ต่ออายุสิทธิ์เข้าถึงของตัวเองประมาณทุกหนึ่งชั่วโมง
- **เพิกถอนได้ทีละเครื่อง** กด "เพิกถอน" ในหน้าเดิม เครื่องนั้นจะหยุดทำงานภายในหนึ่ง
  ชั่วโมง โดยที่คุณไม่ต้องเข้าถึงตัวเครื่องเลย และไม่ทำให้คุณหลุดจากที่อื่น
- **ใช้สิทธิ์ของคุณเอง** บทบาทและระดับสิทธิ์เดียวกับที่คุณเห็นในเบราว์เซอร์ ถ้าผู้ดูแล
  เปลี่ยนบทบาทของคุณ การเชื่อมต่อทุกอันเปลี่ยนตามทันที เพราะฐานข้อมูลตัดสินตอนที่มี
  การค้นหา ไม่ได้ฝังไว้ใน token

**ทำไมต้องกรอกรหัสผ่านอีกครั้ง** ระบบสร้าง *เซสชันแยกต่างหาก* ให้ MCP แทนที่จะใช้
เซสชันของเบราว์เซอร์ เพราะ Supabase หมุนเวียน refresh token ภายในเซสชันเดียวกัน
หากใช้ร่วมกัน คุณจะหลุดออกจากเว็บแอปเองในอีกหนึ่งชั่วโมงต่อมา โดยไม่มีอะไรบอกสาเหตุ

**การเชื่อมต่อรายงานกลับมาที่ Karant ทุกครั้งที่ต่ออายุ** นั่นคือเหตุผลที่ "ใช้ล่าสุด"
เป็นปัจจุบันเสมอ และที่การเพิกถอนไปถึงเครื่องที่คุณไม่ได้ถืออยู่แล้ว หากติดต่อ Karant
ไม่ได้ server จะ **หยุดทำงาน** แทนที่จะทำงานต่อโดยไม่มีใครกำกับ — ตรงข้ามกับพฤติกรรม
เดิมที่ token หมดอายุแล้วยังตอบทุกคำถามด้วยผลลัพธ์ว่าง

รายละเอียดใน `supabase/migrations/0039_mcp_connections.sql` และ `0041`

#### วิธีเดิม (ยังใช้ได้) — `KARANT_MCP_ACCESS_TOKEN`

> **อ่านตรงนี้ก่อนเลือกใช้วิธีนี้.** token แบบนี้คือ `access_token` ของผู้ใช้ ซึ่ง
> **หมดอายุในราวหนึ่งชั่วโมง** และเมื่อหมดอายุ **ไม่มี error ใด ๆ** — server ยังสตาร์ต
> ได้ tools ยังขึ้นครบเจ็ดตัว และทุกคำถามตอบกลับมาเป็น "ไม่มีข้อมูล" เพราะ RLS กรอง
> ทุกแถวออก AI client จะรายงานว่า "โครงการนี้ไม่มีเอกสาร" ต่อผู้ใช้อย่างมั่นใจ ทั้งที่
> คลังเอกสารครบถ้วน
>
> วัดจริงเมื่อ 2026-08-06: token ในเครื่องหมดอายุไปแล้ว 2,485 นาที และ
> `npm run mcp-checks` ล้มเหลว 6 จาก 10 โดยดูเหมือน server พัง
>
> เก็บไว้เพื่อความเข้ากันได้กับการตั้งค่าเดิมเท่านั้น สำหรับงานจริงให้ใช้
> `KARANT_MCP_TOKEN` ด้านบน

สมัครผู้ใช้ที่แอปหรือผ่าน API แล้วผูกเข้า demo org:

```sql
select join_demo_org('you@example.com');
```

> **Corrected 2026-08-04 — it is in a COOKIE, not localStorage.**
>
> This section used to say localStorage. The web app uses `@supabase/ssr`, which
> stores the session in a cookie named `sb-<project-ref>-auth-token`, so
> localStorage is empty and looking there finds nothing.
>
> Sign in to the app, then run this in the browser console. It copies the token
> straight to the clipboard, and handles the chunked form Supabase uses for long
> sessions (`…-auth-token.0`, `.1`), which the single-cookie pattern misses:
>
> ```js
> copy(JSON.parse(atob(decodeURIComponent(
>   document.cookie.split('; ')
>     .filter(c => c.startsWith('sb-<project-ref>-auth-token'))
>     .sort()
>     .map(c => c.split('=').slice(1).join('='))
>     .join('')
> ).replace(/^base64-/, ''))).access_token)
> ```
>
> **Put your own project ref in that pattern.** A browser holds one such cookie
> PER PROJECT, and a generic `sb-[a-z0-9]+-auth-token` match takes whichever
> comes first — measured: it picked a four-day-expired token from an unrelated
> project, and every tool then failed with PostgREST's
> `No suitable key or wrong key type`, which names no cause.
>
> **The whole cookie value also works.** `index.mjs` accepts either a bare JWT or
> the entire `base64-…` blob and pulls `access_token` out of it. What it cannot
> fix is a TRUNCATED copy — DevTools clips long cookie values in the table view,
> which is why the console one-liner above is the better route.
>
> `KARANT_MCP_ACCESS_TOKEN` is NOT `SUPABASE_ACCESS_TOKEN`. The latter is the
> Supabase CLI's management PAT (`sbp_…`) for `db:types` and `db:push`. They
> shared one name until 2026-08-04, which meant this server could never start.
> `KARANT_MCP_TOKEN` is a third thing again — a Karant connection token — and
> none of the three falls back to another, deliberately.

### 4. ทดสอบก่อนต่อเข้า AI

```bash
npm run mcp:inspect        # จาก root ของโปรเจกต์
cd mcp && npm run inspect  # หรือจากในโฟลเดอร์ mcp/
```

เปิด MCP Inspector ในเบราว์เซอร์ — กดเรียก tool ทีละตัวดูผลได้ **ทำขั้นนี้ก่อนเสมอ** ดีบั๊กที่นี่ง่ายกว่าไปงมใน Claude Code สิบเท่า

> ทั้งสองคำสั่งมีอยู่จริง แต่คนละที่ — `inspect` อยู่ใน `mcp/package.json` และ
> `mcp:inspect` อยู่ที่ root เอกสารนี้เคยเขียนแค่ `npm run inspect` เฉย ๆ ซึ่งจะ
> ล้มเหลวถ้ารันจาก root

---

> **`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are now optional
> overrides.** When they are unset, `index.mjs` falls back to
> `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (then the
> legacy anon key). Set them only when this server must target a *different*
> project than the local web app.
>
> Leaving them blank in `.env.local` is the recommended state, because a second
> copy of a fact can go stale. It already did: on 2026-08-01, mid project
> migration, the canonical variables were blanked while these still held the old
> project's values — so the only populated copy was the wrong one.
> `npm run env-check` fails on exactly that shape now.
>
> **`KARANT_MCP_ACCESS_TOKEN` has no fallback and must not get one.** It is a signed-in
> user's `access_token`, and it is the reason every RLS policy applies to this
> server. There is no app-wide equivalent because there is no app-wide user.

## ต่อเข้า AI แต่ละตัว

### Claude Code

```bash
claude mcp add karant \
  --env NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co \
  --env NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
  --env KARANT_MCP_TOKEN=krnt_v1.... \
  -- node D:/github/karant/mcp/index.mjs
```

หน้า **การเชื่อมต่อ MCP** ในแอปสร้างคำสั่งนี้ให้พร้อมคัดลอก โดยเติมค่าจริงให้แล้ว

ตรวจด้วย `claude mcp list`

### Claude Desktop

แก้ `%APPDATA%\Claude\claude_desktop_config.json` (Windows) แล้ว**ปิดเปิดโปรแกรมใหม่**

```json
{
  "mcpServers": {
    "karant": {
      "command": "node",
      "args": ["D:/github/karant/mcp/index.mjs"],
      "env": {
        "NEXT_PUBLIC_SUPABASE_URL": "https://<ref>.supabase.co",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_...",
        "KARANT_MCP_TOKEN": "krnt_v1...."
      }
    }
  }
}
```

### Cursor

`.cursor/mcp.json` ในโปรเจกต์ (หรือ `~/.cursor/mcp.json` สำหรับทุกโปรเจกต์) — รูปแบบเดียวกับ Claude Desktop

### Windsurf / Cline / VS Code

ใช้รูปแบบ `mcpServers` เหมือนกัน ต่างแค่ที่อยู่ไฟล์ config

Cline บน Windows อยู่ที่
`%APPDATA%\Code\User\globalStorage\saoudrizwan.claude-dev\settings\cline_mcp_settings.json`

อีกวิธีที่สะอาดกว่าคือชี้ไปที่ `.env.local` แทนการใส่ค่าลงใน config โดยตรง — ไม่มี
ความลับใดอยู่ในไฟล์ config เลย:

```json
{
  "mcpServers": {
    "karant": {
      "command": "node",
      "args": ["--env-file=D:/github/karant/.env.local", "D:/github/karant/mcp/index.mjs"]
    }
  }
}
```

`--env-file` ถูกอ่านตอนโปรเซสเริ่มทำงานเท่านั้น ดังนั้นหลังแก้ `.env.local` ต้องปิด
เปิด server ใน Cline ใหม่

---

## เครื่องมือที่มี

| Tool | ทำอะไร |
|---|---|
| `karant_whoami` | บอกว่า token นี้คือใคร org / role / clearance |
| `karant_list_projects` | รายการโครงการทั้งหมดที่ token นี้เข้าถึงได้ |
| `karant_check_coverage` | **ด่านความครบถ้วน** — บอกว่าเอกสารสำคัญตัวไหนหาย |
| `karant_search` | ค้นหาข้ามโครงการ ตัดคำไทยให้เอง คืน citation anchor |
| `karant_get_decisions` | ADR ที่ทีมตัดสินไปแล้ว |
| `karant_get_document` | อ่านเอกสารทั้งฉบับเรียงตามลำดับ |
| `karant_add_note` | บันทึกความรู้ที่ไม่มีในเอกสารไหนเลย |

### สองอย่างที่ทำให้ server ตัวนี้ต่างจาก MCP ทั่วไป

**1. ไม่มี authorization logic ในไฟล์นี้เลยแม้แต่บรรทัดเดียว**

Server คุยกับ Supabase ด้วย token ของผู้ใช้ ดังนั้น RLS ใน `0001_init.sql` บังคับใช้ทั้งหมด ถ้าโค้ดในไฟล์นี้มีบั๊กแล้วเผลอขอข้อมูลลูกค้ารายอื่น **ฐานข้อมูลก็ยังปฏิเสธอยู่ดี** — นี่คือเหตุผลที่ผลักเรื่อง isolation ลงไปอยู่ใน RLS ตั้งแต่แรก

**2. ความครบถ้วนติดไปกับผลค้นหาทุกครั้ง**

`karant_search` แนบคำเตือนความครบถ้วนไปกับทุกชุดผลลัพธ์ ไม่ว่าโมเดลจะเรียก `karant_check_coverage` หรือไม่ เพราะคำอธิบาย tool เป็นแค่การชี้แนะ ไม่ใช่การบังคับ — โมเดลข้ามได้ แต่คำเตือนจะเข้าไปอยู่ใน context อยู่ดี

---

## ปัญหาที่เจอบ่อย

| อาการ | สาเหตุ |
|---|---|
| host ไม่เห็น server | ใช้ path เต็มของ `node` และของ `index.mjs` — host ไม่ได้ใช้ PATH เดียวกับ terminal คุณ |
| `Missing config` | env ไม่ได้ถูกส่ง ตรวจ block `env` ใน config |
| ทุก tool คืนค่าว่าง | ใช้ `KARANT_MCP_ACCESS_TOKEN` แล้วหมดอายุ (ปกติ 1 ชม.) หรือผู้ใช้ยังไม่ได้ผูกกับ org — RLS กรองทุกแถวออกเงียบ ๆ ไม่มี error **ทางแก้ถาวรคือย้ายไปใช้ `KARANT_MCP_TOKEN`** ซึ่งต่ออายุตัวเองและไม่มีอาการนี้ |
| server หยุดเอง พร้อมข้อความ `this connection has been revoked` | มีคนกด "เพิกถอน" ในหน้าการเชื่อมต่อ MCP — ตั้งใจให้เป็นแบบนี้ สร้างการเชื่อมต่อใหม่ |
| server หยุดเอง พร้อมข้อความ `Karant could not be reached` | ติดต่อฐานข้อมูลไม่ได้ตอนต่ออายุ server หยุดแทนที่จะทำงานต่อโดยไม่มีใครกำกับ (fail closed) ตรวจเครือข่ายแล้วเริ่มใหม่ |
| ค้นภาษาไทยไม่เจอ | เช็คว่า `chunks.text_seg` มีค่า ถ้าเป็น NULL แปลว่า ingest worker ยังไม่ได้ตัดคำ |
| Claude Desktop ไม่โหลด config | ต้องปิดโปรแกรมให้สนิทก่อนเปิดใหม่ ไม่ใช่แค่ปิดหน้าต่าง |

**อย่า `console.log()` ใน stdio server** — stdout คือช่องทางของโปรโตคอล ถ้าพิมพ์อะไรลงไปจะทำให้ JSON-RPC พัง ใช้ `console.error()` เท่านั้น

---

## เส้นทางไปสู่ production

1. **ตอนนี้** — stdio + token ใส่มือ สำหรับคุณและ design partner
2. **มีลูกค้าจ่ายเงินแล้ว** — remote MCP (`StreamableHTTPServerTransport`) + OAuth ผู้ใช้กด authorize ครั้งเดียว ไม่ต้อง copy token อีก
3. **หลังจากนั้น** — เพิ่ม dense retrieval โดยส่ง embedding เข้า `search_chunks()` (SQL รองรับอยู่แล้ว รอแค่ embedding provider)

ตอนย้ายไป remote **tools ทั้ง 7 ตัวไม่ต้องแก้** เปลี่ยนแค่ transport กับวิธีได้ token มา

---

## MCP กับ Skill ต่างกันยังไง

| | **MCP Server** | **Skill** |
|---|---|---|
| คืออะไร | เซิร์ฟเวอร์ที่ให้เครื่องมือ | โฟลเดอร์ที่มี `SKILL.md` เป็นคำสั่งให้ AI |
| ใช้ได้กับ | Claude Code, Claude Desktop, Cursor, Windsurf, Cline, VS Code | เฉพาะผลิตภัณฑ์ของ Claude |
| เข้าถึงข้อมูลหลัง auth | ได้ (OAuth หรือ token) | ต้องแนบสคริปต์ไปเอง |
| เหมาะกับ | **การเข้าถึงข้อมูล** | **วิธีทำงาน / ขั้นตอน** |

**ทั้งสองอย่างไม่ใช่ทางเลือกแทนกัน แต่เป็นคนละชั้น**

- **MCP = ท่อ** — AI เอื้อมถึงข้อมูลได้อย่างไร
- **Skill = คู่มือ** — AI ควรใช้ข้อมูลนั้นอย่างไรให้ถูกวิธี

สำหรับ Karant ควรทำ **ทั้งคู่** โดยทำ MCP ก่อน เพราะเป้าหมายที่ตั้งไว้คือ "ใช้ได้กับ AI ทุกตัว" ซึ่ง Skill ทำไม่ได้ แล้วค่อยเพิ่ม Skill ทีหลังเพื่อสอนขั้นตอนการทำงาน เช่น *"ก่อนตอบคำถามเรื่องเงินให้เรียก check_coverage ทุกครั้ง แล้วถ้า ready=false ให้ปฏิเสธพร้อมบอกชื่อไฟล์ที่ขาด"*

ดูตัวอย่าง Skill ที่ `skills/karant-review/SKILL.md`

## The factory tools

Four more, added 2026-08-07 and **all read-only**.

| tool | what it answers |
|---|---|
| `karant_list_runs` | what is on the factory floor, and which gate each run waits at |
| `karant_list_requirements` | clause -> requirement -> test, for one run, with every quote verbatim |
| `karant_get_test_results` | which tests have actually run, and **which machine reported each verdict** |
| `karant_find_precedent` | whether the team already decided this, and why |

**None of them can start a run or open a gate, and that is deliberate.** Gates
exist so a person presses them; a tool that could press one would let an
assistant route around the one property the Software Factory is built on.
`mcp-checks` asserts the absence of `karant_start_run` and `karant_open_gate`
rather than leaving it to be noticed.

Two answer with a caveat attached, because the honest answer needs one:

- `karant_get_test_results` says plainly that `not_run` means nothing has run
  it, and that a pass was reported by a machine Karant does not control.
- `karant_find_precedent` matches by text similarity, and `pg_trgm` cannot tell
  Thai tone marks apart — `similarity('ค่า', 'ค้า')` is 1.0 and those are
  different words. It proposes candidates; it never claims a match.
