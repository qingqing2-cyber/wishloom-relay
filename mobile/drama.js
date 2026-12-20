/**
 * 西柚手机端 · 短剧页（2026-12-20，M2）
 *
 *   短剧项目列表（project:list + project:cover）
 *     └ 一个项目 → 章节 / 镜头（分镜）/ 角色
 *         章节列表 → 某章镜头卡片（图 / 视频 / 音频预览 + 画面中文 + 台词）
 *         镜头编辑：name / visualZh / 景别 / 运镜 / 时长 / 台词 → flow:patchScript + flow:patchLines
 *         角色编辑：flow:patchCharacter
 *         生成类动作（出图 / 出视频 / 配音 / 重写）走「让 Agent 做」→ 对话页发指令，在电脑上执行
 */
import { rpc } from './api.js'
import * as U from './ui.js'

const { h } = U

export function createDrama(ctx) {
  const { S } = ctx
  let rootEl = null
  /** list → project（tab=shots|chars）→ shots（chapterId） */
  const nav = { level: 'list', projectId: '', tab: 'shots', chapterId: '' }
  let projects = null
  let projectsErr = ''
  let loading = ''
  let project = null
  let projectErr = ''
  let coverMap = {}

  const btn = (text, cls, fn) => h('button', { class: `btn mini ${cls || ''}`, type: 'button', onclick: fn }, text)

  function topBar(title, onBack) {
    const bar = h('div', { class: 'subbar' })
    if (onBack) bar.appendChild(h('button', { class: 'btn mini ghost', type: 'button', onclick: onBack }, '‹ 返回'))
    bar.appendChild(h('div', { class: 'subbar-title', text: title }))
    return bar
  }

  function paint() {
    const root = rootEl
    if (!root) return
    U.clear(root)
    if (nav.level === 'list') return paintList(root)
    if (nav.level === 'project') return paintProject(root)
    return paintShots(root)
  }

  // ────────────────────────────────────────────── 项目列表

  async function loadProjects() {
    loading = 'projects'
    projectsErr = ''
    try {
      const all = await rpc('project:list')
      projects = (Array.isArray(all) ? all : []).filter((p) => (p.mode || 'drama') !== 'novel')
      loading = ''
      if (rootEl && nav.level === 'list') paint()
      // 封面一个个异步取（失败不影响列表）
      for (const p of projects.slice(0, 40)) {
        rpc('project:cover', p.id)
          .then((r) => {
            const f = r?.file || r?.data?.file || ''
            if (!f) return
            coverMap[p.id] = f
            if (rootEl && nav.level === 'list') {
              const holder = rootEl.querySelector(`[data-cover="${CSS.escape(p.id)}"]`)
              if (holder && !holder.firstChild && holder.getAttribute('data-p') === p.id) {
                holder.appendChild(U.mediaEl(p.id, f, { class: 'cover-img', alt: p.title || '' }))
                U.fillMedia(holder)
              }
            }
          })
          .catch(() => {})
      }
      return
    } catch (e) {
      loading = ''
      projectsErr = e?.message || '读取失败'
      if (rootEl && nav.level === 'list') paint()
    }
  }

  function paintList(root) {
    root.appendChild(h('div', { class: 'page-head' },
      h('div', { class: 'page-title', text: '短剧项目' }),
      btn('刷新', 'ghost', () => loadProjects()),
    ))
    if (projectsErr) {
      root.appendChild(h('div', { class: 'hint err', text: `读不到项目：${projectsErr}` }))
      return
    }
    if (!projects) {
      root.appendChild(h('div', { class: 'empty', text: loading ? '正在读项目…' : '' }))
      return
    }
    if (!projects.length) {
      root.appendChild(h('div', { class: 'empty' },
        h('div', { text: '电脑上还没有短剧项目' }),
        h('div', { class: 'hint', text: '回到「对话」页，让 Agent 帮你从小说拆出一部短剧。' }),
      ))
      return
    }
    const list = h('div', { class: 'cards' })
    for (const p of projects) {
      const cover = h('div', { class: 'cover-box', 'data-cover': p.id, 'data-p': p.id })
      if (coverMap[p.id]) cover.appendChild(U.mediaEl(p.id, coverMap[p.id], { class: 'cover-img', alt: p.title || '' }))
      const card = h('button', { class: 'drama-card', type: 'button', onclick: () => openProject(p) },
        cover,
        h('div', { class: 'drama-info' },
          h('div', { class: 'book-title', text: p.title || p.id }),
          h('div', { class: 'book-meta', text: [`${p.chapterCount || 0} 章`, `${p.shotCount || 0} 镜`, p.aspectRatio || '', p.updatedAt ? `更新 ${U.fmtTime(Date.parse(p.updatedAt) || Number(p.updatedAt) || 0)}` : ''].filter(Boolean).join(' · ') }),
        ),
      )
      list.appendChild(card)
    }
    root.appendChild(list)
    U.fillMedia(list)
  }

  function openProject(p) {
    nav.level = 'project'
    nav.projectId = p.id
    nav.tab = 'shots'
    nav.chapterId = ''
    project = null
    projectErr = ''
    paint()
    loadProject()
  }

  async function loadProject() {
    const id = nav.projectId
    projectErr = ''
    if (!project) {
      if (rootEl && nav.level !== 'list') paint()
    }
    try {
      const p = await rpc('project:read', id)
      if (nav.projectId !== id) return
      project = p
    } catch (e) {
      if (nav.projectId !== id) return
      projectErr = e?.message || '读取项目失败'
    }
    if (rootEl && nav.level !== 'list') paint()
  }

  // ────────────────────────────────────────────── 项目内

  function paintProject(root) {
    const title = project?.title || (projects || []).find((p) => p.id === nav.projectId)?.title || nav.projectId
    root.appendChild(topBar(title, () => {
      nav.level = 'list'
      nav.projectId = ''
      project = null
      paint()
      if (!projects) loadProjects()
    }))
    if (projectErr) {
      root.appendChild(h('div', { class: 'hint err', text: projectErr }))
      root.appendChild(btn('重试', 'ghost', () => loadProject()))
      return
    }
    if (!project) {
      root.appendChild(h('div', { class: 'empty', text: '正在读项目…' }))
      return
    }
    const tabs = h('div', { class: 'seg-tabs' })
    for (const [key, label] of [['shots', '章节 / 分镜'], ['chars', '角色']]) {
      tabs.appendChild(h('button', {
        class: `seg-tab${nav.tab === key ? ' on' : ''}`, type: 'button',
        onclick: () => {
          nav.tab = key
          paint()
        },
      }, label))
    }
    root.appendChild(tabs)
    const body = h('div', { class: 'page-body' })
    root.appendChild(body)
    if (nav.tab === 'shots') paintChapters(body)
    else paintChars(body)
  }

  function chaptersOf(p) {
    const chapters = Array.isArray(p.chapters) ? p.chapters : []
    const shots = Array.isArray(p.shots) ? p.shots : []
    const byId = new Map(shots.map((s) => [s.id, s]))
    const groups = []
    const used = new Set()
    for (const c of chapters) {
      const arr = (Array.isArray(c.shotIds) ? c.shotIds : []).map((sid) => byId.get(sid)).filter(Boolean)
      for (const s of arr) used.add(s.id)
      groups.push({ id: c.id, name: c.name || c.id, summary: c.summary || '', shots: arr })
    }
    const rest = shots.filter((s) => !used.has(s.id))
    if (rest.length) groups.push({ id: '__rest', name: '未分章镜头', summary: '', shots: rest })
    return groups
  }

  function paintChapters(body) {
    const p = project
    const groups = chaptersOf(p)
    const brief = h('div', { class: 'row-between' })
    brief.appendChild(h('span', { class: 'hint', text: `共 ${(p.chapters || []).length} 章 · ${(p.shots || []).length} 镜 · ${(p.characters || []).length} 个角色` }))
    brief.appendChild(btn('让 Agent 处理', 'ghost', () => ctx.gotoChat(p.id, '看一下这个短剧项目现在的进度，接下来该做什么？先告诉我，再动手。')))
    body.appendChild(brief)
    if (!groups.length) {
      body.appendChild(h('div', { class: 'empty' }, h('div', { text: '还没有章节和分镜' }), h('div', { class: 'hint', text: '可以让 Agent 从小说原文拆章、拆镜。' })))
      return
    }
    const list = h('div', { class: 'list' })
    for (const g of groups) {
      const firstShot = g.shots.find((s) => U.currentFile(s.image))
      const thumb = firstShot ? U.mediaEl(p.id, U.currentFile(firstShot.image), { class: 'chap-thumb', alt: '' }) : null
      list.appendChild(h('button', { class: 'list-row chap-row', type: 'button', onclick: () => openChapterShots(g) },
        thumb,
        h('span', { class: 'list-main' },
          h('span', { class: 'list-title', text: g.name }),
          h('span', { class: 'hint', text: `${g.shots.length} 镜${g.summary ? ` · ${String(g.summary).slice(0, 28)}` : ''}` }),
        ),
        h('span', { class: 'list-arrow', text: '›' }),
      ))
    }
    body.appendChild(list)
    U.fillMedia(list)
  }

  function openChapterShots(g) {
    nav.level = 'shots'
    nav.chapterId = g.id
    nav._chapterName = g.name
    paint()
  }

  function paintChars(body) {
    const p = project
    const chars = Array.isArray(p.characters) ? p.characters : []
    if (!chars.length) {
      body.appendChild(h('div', { class: 'empty' }, h('div', { text: '还没有角色' }), h('div', { class: 'hint', text: '可以让 Agent 从原文里提取角色。' })))
      return
    }
    for (const c of chars) {
      const rel = U.currentFile(c.image)
      const card = h('div', { class: 'card char-card' })
      if (rel) card.appendChild(U.mediaEl(p.id, rel, { class: 'char-thumb', alt: c.name || '' }))
      card.appendChild(h('div', { class: 'char-main' },
        h('div', { class: 'char-name' }, c.name || c.id, c.role ? h('span', { class: 'tag' }, c.role) : null),
        h('div', { class: 'hint', text: [c.identity, c.personality, c.goal].filter(Boolean).join(' · ').slice(0, 80) || '（还没写描述）' }),
        h('div', { class: 'char-acts' },
          btn('编辑', 'ghost', () => editCharacter(c)),
          btn('让 Agent 改', 'ghost', () => ctx.gotoChat(p.id, `帮我完善角色「${c.name || c.id}」（${c.id}）的设定：身份、外形、性格、目标。`)),
          btn('让 Agent 出图', 'ghost', () => ctx.gotoChat(p.id, `给角色「${c.name || c.id}」（${c.id}）出一张角色图。`)),
        ),
      ))
      body.appendChild(card)
    }
    U.fillMedia(body)
  }

  // ────────────────────────────────────────────── 某章的镜头

  function paintShots(root) {
    const p = project
    const title = nav._chapterName || '分镜'
    root.appendChild(topBar(title, () => {
      nav.level = 'project'
      nav.chapterId = ''
      paint()
    }))
    if (!p) {
      root.appendChild(h('div', { class: 'empty', text: '正在读项目…' }))
      return
    }
    const chap = (p.chapters || []).find((c) => c.id === nav.chapterId) || null
    if (chap && nav.level === 'shots') {
      const tools = h('div', { class: 'chapter-tools' })
      tools.appendChild(btn('改本章信息', 'ghost', () => editChapterInfo(chap)))
      tools.appendChild(btn('让 Agent 拆分镜', 'ghost', () => ctx.gotoChat(p.id, `给「${chap.name || chap.id}」（${chap.id}）拆分镜：按这一章原文出镜头卡，别动其他章已经做好的。`)))
      root.appendChild(tools)
    }
    const g = chaptersOf(p).find((x) => x.id === nav.chapterId) || { shots: [] }
    const body = h('div', { class: 'page-body' })
    root.appendChild(body)
    if (!g.shots.length) {
      body.appendChild(h('div', { class: 'empty' }, h('div', { text: '这一章还没有镜头' }), h('div', { class: 'hint', text: '可以让 Agent 给这一章拆分镜。' })))
      return
    }
    for (const s of g.shots) {
      const img = U.currentFile(s.image)
      const vid = U.currentFile(s.video)
      const aud = U.currentFile(s.audio)
      const card = h('div', { class: 'card shot-card' })
      const head = h('div', { class: 'shot-head' },
        h('span', { class: 'shot-id', text: s.id }),
        h('span', { class: 'shot-name', text: s.name || '' }),
        h('span', { class: 'spacer' }),
        h('span', { class: 'hint', text: [s.shotSize, s.cameraMove, s.duration ? `${s.duration}s` : ''].filter(Boolean).join(' · ') }),
      )
      card.appendChild(head)
      if (img) {
        const im = U.mediaEl(p.id, img, { class: 'shot-img', alt: s.name || s.id })
        im.addEventListener('click', () => openLightbox(p.id, img))
        card.appendChild(im)
      }
      if (vid) card.appendChild(U.mediaEl(p.id, vid, { class: 'shot-video' }))
      if (aud) card.appendChild(U.mediaEl(p.id, aud, { class: 'shot-audio' }))
      if (s.visualZh) card.appendChild(h('div', { class: 'shot-visual' }, U.richText(s.visualZh)))
      const lines = Array.isArray(s.lines) && s.lines.length ? s.lines : null
      if (lines) {
        const box = h('div', { class: 'shot-lines' })
        for (const ln of lines.slice(0, 6)) {
          box.appendChild(h('div', { class: 'shot-line' }, h('b', { text: ln.who ? `${ln.who}：` : '' }), String(ln.text || '')))
        }
        if (lines.length > 6) box.appendChild(h('div', { class: 'hint', text: `…还有 ${lines.length - 6} 句` }))
        card.appendChild(box)
      } else if (s.scriptLinesText) {
        card.appendChild(h('div', { class: 'shot-lines', text: String(s.scriptLinesText).slice(0, 200) }))
      }
      const acts = h('div', { class: 'char-acts' },
        btn('编辑这一镜', 'ghost', () => editShot(s)),
        btn('让 Agent 出图', 'ghost', () => ctx.gotoChat(p.id, `给镜头 ${s.id}（${s.name || ''}）出图。`)),
        btn('让 Agent 出视频', 'ghost', () => ctx.gotoChat(p.id, `给镜头 ${s.id}（${s.name || ''}）出视频。`)),
      )
      card.appendChild(acts)
      body.appendChild(card)
    }
    U.fillMedia(body)
  }

  function editChapterInfo(chap) {
    const pid = nav.projectId
    const fName = h('input', { class: 'inp', type: 'text', placeholder: '章节名' })
    fName.value = chap.name || ''
    const fSum = h('textarea', { class: 'inp area', rows: '5', placeholder: '这一章讲了什么（概要）' })
    fSum.value = chap.summary || ''
    const err = h('div', { class: 'hint err' })
    const sh = U.openSheet({
      title: `本章信息 · ${chap.id}`,
      content: h('div', { class: 'form' },
        h('label', { class: 'fld' }, h('span', {}, '章节名'), fName),
        h('label', { class: 'fld' }, h('span', {}, '概要'), fSum),
        err,
        h('div', { class: 'dlg-btns' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => sh.close() }, '取消'),
          h('button', {
            class: 'btn primary', type: 'button', onclick: async () => {
              const patch = {}
              if (fName.value.trim() !== String(chap.name || '')) patch.name = fName.value.trim()
              if (fSum.value !== String(chap.summary || '')) patch.summary = fSum.value
              if (!Object.keys(patch).length) return sh.close()
              try {
                await rpc('flow:patchChapter', pid, chap.id, patch)
                nav._chapterName = fName.value.trim() || chap.name || chap.id
                sh.close()
                project = null
                await loadProject()
                U.toast('本章信息已保存')
              } catch (e) {
                err.textContent = e?.message || '保存失败'
              }
            },
          }, '保存'),
        ),
      ),
    })
  }

  function openLightbox(pid, rel) {
    const sh = U.openSheet({
      title: '',
      full: true,
      content: h('div', { class: 'lightbox' },
        U.mediaEl(pid, rel, { class: 'lightbox-img', alt: '' }),
        h('div', { class: 'dlg-btns' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => sh.close() }, '关闭')),
      ),
    })
    U.fillMedia(sh.body)
  }

  // ────────────────────────────────────────────── 编辑镜头

  function editShot(s) {
    const pid = nav.projectId
    const fName = h('input', { class: 'inp', type: 'text' })
    fName.value = s.name || ''
    const fSize = h('input', { class: 'inp', type: 'text', placeholder: '大远景 / 近景 / 特写…' })
    fSize.value = s.shotSize || ''
    const fMove = h('input', { class: 'inp', type: 'text', placeholder: '推 / 拉 / 摇 / 固定…' })
    fMove.value = s.cameraMove || ''
    const fDur = h('input', { class: 'inp', type: 'number', min: '1', max: '120', step: '1' })
    fDur.value = String(s.duration || 5)
    const fVis = h('textarea', { class: 'inp area', rows: '6', placeholder: '画面里发生什么（中文描述）' })
    fVis.value = s.visualZh || ''
    const fSfx = h('input', { class: 'inp', type: 'text', placeholder: '脚步 / 海浪 / 静默…' })
    fSfx.value = s.sfx || ''
    const fTrans = h('input', { class: 'inp', type: 'text', placeholder: '硬切 / 叠化 / 淡出…' })
    fTrans.value = s.transition || ''

    // 台词行编辑
    const lines = Array.isArray(s.lines) ? s.lines.map((l) => ({ who: l.who || '', text: l.text || '', emotion: l.emotion || '' })) : []
    const linesBox = h('div', { class: 'lines-edit' })
    function paintLines() {
      U.clear(linesBox)
      lines.forEach((ln, i) => {
        const who = h('input', { class: 'inp sm', type: 'text', placeholder: '谁' })
        who.value = ln.who
        who.addEventListener('input', () => { ln.who = who.value })
        const txt = h('input', { class: 'inp', type: 'text', placeholder: '台词' })
        txt.value = ln.text
        txt.addEventListener('input', () => { ln.text = txt.value })
        const del = h('button', { class: 'btn mini ghost danger', type: 'button', onclick: () => { lines.splice(i, 1); paintLines() } }, '删')
        linesBox.appendChild(h('div', { class: 'line-row' }, who, txt, del))
      })
      linesBox.appendChild(btn('＋ 加一句台词', 'ghost', () => { lines.push({ who: '', text: '', emotion: '' }); paintLines() }))
    }
    paintLines()

    const err = h('div', { class: 'hint err' })
    const sh = U.openSheet({
      title: `编辑镜头 · ${s.id}`,
      full: true,
      content: h('div', { class: 'form' },
        h('label', { class: 'fld' }, h('span', {}, '镜头名'), fName),
        h('div', { class: 'fld-2' },
          h('label', { class: 'fld' }, h('span', {}, '景别'), fSize),
          h('label', { class: 'fld' }, h('span', {}, '运镜'), fMove),
        ),
        h('div', { class: 'fld-2' },
          h('label', { class: 'fld' }, h('span', {}, '时长（秒）'), fDur),
          h('label', { class: 'fld' }, h('span', {}, '转场'), fTrans),
        ),
        h('label', { class: 'fld' }, h('span', {}, '音效'), fSfx),
        h('label', { class: 'fld' }, h('span', {}, '画面描述（中文）'), fVis),
        h('div', { class: 'fld' }, h('span', { class: 'lbl' }, '台词'), linesBox),
        err,
        h('div', { class: 'dlg-btns' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => sh.close() }, '取消'),
          h('button', {
            class: 'btn primary', type: 'button', onclick: async () => {
              try {
                const patch = {
                  name: fName.value.trim(),
                  shotSize: fSize.value.trim(),
                  cameraMove: fMove.value.trim(),
                  duration: Math.max(1, Math.min(120, Number(fDur.value) || 5)),
                  visualZh: fVis.value,
                  sfx: fSfx.value.trim(),
                  transition: fTrans.value.trim(),
                }
                await rpc('flow:patchScript', pid, s.id, patch)
                const oldLines = Array.isArray(s.lines) ? s.lines : []
                const changed = JSON.stringify(lines.map((l) => [l.who, l.text])) !== JSON.stringify(oldLines.map((l) => [l.who || '', l.text || '']))
                if (changed) await rpc('flow:patchLines', pid, s.id, lines.map((l) => ({ who: l.who, text: l.text, voice: '', emotion: l.emotion || '' })))
                sh.close()
                project = null
                await loadProject()
                U.toast('镜头已保存')
              } catch (e) {
                err.textContent = e?.message || '保存失败'
              }
            },
          }, '保存'),
        ),
      ),
    })
  }

  // ────────────────────────────────────────────── 编辑角色

  function editCharacter(c) {
    const pid = nav.projectId
    const fields = [
      ['name', '名字', false],
      ['role', '定位（主角/配角/反派…）', false],
      ['identity', '身份', false],
      ['appearance', '外形', true],
      ['personality', '性格', true],
      ['goal', '目标', true],
      ['fear', '软肋 / 恐惧', true],
    ]
    const inputs = {}
    const box = h('div', { class: 'form' })
    for (const [key, label, multi] of fields) {
      const inp = multi ? h('textarea', { class: 'inp area', rows: '3' }) : h('input', { class: 'inp', type: 'text' })
      inp.value = String(c[key] ?? '')
      inputs[key] = inp
      box.appendChild(h('label', { class: 'fld' }, h('span', {}, label), inp))
    }
    const err = h('div', { class: 'hint err' })
    const sh = U.openSheet({
      title: `编辑角色 · ${c.name || c.id}`,
      full: true,
      content: h('div', {}, box, err,
        h('div', { class: 'dlg-btns' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => sh.close() }, '取消'),
          h('button', {
            class: 'btn primary', type: 'button', onclick: async () => {
              const patch = {}
              for (const [key] of fields) {
                const v = inputs[key].value
                if (v !== String(c[key] ?? '')) patch[key] = v
              }
              if (!Object.keys(patch).length) return sh.close()
              try {
                await rpc('flow:patchCharacter', pid, c.id, patch)
                sh.close()
                project = null
                await loadProject()
                U.toast('角色已保存')
              } catch (e) {
                err.textContent = e?.message || '保存失败'
              }
            },
          }, '保存'),
        ),
      ),
    })
  }

  // ────────────────────────────────────────────── 挂载

  function mount(root) {
    rootEl = root
    paint()
    if (nav.level === 'list' && !projects) loadProjects()
    if (nav.level !== 'list' && !project) loadProject()
  }

  function unmount() {
    rootEl = null
  }

  function reset() {
    nav.level = 'list'
    nav.projectId = ''
    projects = null
    project = null
  }

  return { mount, unmount, reset }
}
