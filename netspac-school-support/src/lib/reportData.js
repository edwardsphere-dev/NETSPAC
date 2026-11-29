import { supabase } from './supabase.js'

export function fmt2(n) {
  if (n === null || n === undefined) return '-'
  return (Math.round(n * 100) / 100).toFixed(2)
}

export function gradeFor(final, bands) {
  if (final === null || final === undefined) return ''
  const hit = bands.find((b) => Number(b.min_score) <= final)
  return hit ? hit.grade : ''
}

// Works out one learner's result for one submitted register
function computeCell(reg, mark, bands) {
  if (!mark) return null
  const comps = reg.components
  const scores = mark.scores || {}
  const totalMax = comps.reduce((sum, c) => sum + Number(c.max), 0)

  const allCats = comps.every((c) => scores[c.id] !== undefined && scores[c.id] !== null)
  const sbaRaw = allCats ? comps.reduce((sum, c) => sum + Number(scores[c.id]), 0) : null
  const sba = sbaRaw !== null ? (sbaRaw / totalMax) * Number(reg.sba_weight) : null

  const examMark = mark.exam_mark !== null && mark.exam_mark !== undefined ? Number(mark.exam_mark) : null
  const exam = examMark !== null ? (examMark / Number(reg.exam_max)) * Number(reg.exam_weight) : null

  const final = sba !== null && exam !== null ? sba + exam : null
  return { sbaRaw, sba, examMark, exam, final, grade: gradeFor(final, bands) }
}

// Loads everything needed for a class broadsheet or report cards (current term)
export async function loadClassReport(schoolId, classId) {
  const t = await supabase
    .from('terms').select('*, academic_years(name)')
    .eq('school_id', schoolId).eq('is_current', true)
    .maybeSingle()
  if (t.error) return { problem: t.error.message }
  if (!t.data) return { problem: 'The headmaster has not set a current term yet.' }
  const term = t.data

  const l = await supabase
    .from('learners').select('*')
    .eq('class_id', classId).eq('status', 'active')
    .order('full_name')
  if (l.error) return { problem: l.error.message }
  const learners = l.data

  const regs = await supabase
    .from('mark_registers').select('*, subjects(name)')
    .eq('class_id', classId).eq('term_id', term.id)
  if (regs.error) return { problem: regs.error.message }

  const ta = await supabase
    .from('teacher_assignments').select('subject_id, subjects(name)')
    .eq('school_id', schoolId).eq('class_id', classId)
  if (ta.error) return { problem: ta.error.message }

  // Required subjects = chosen by a teacher for this class, or already has a register
  const subjectMap = {}
  ta.data.forEach((x) => { subjectMap[x.subject_id] = { id: x.subject_id, name: x.subjects?.name || 'Subject' } })
  regs.data.forEach((r) => { subjectMap[r.subject_id] = { id: r.subject_id, name: r.subjects?.name || 'Subject' } })

  const subjects = Object.values(subjectMap)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => {
      const reg = regs.data.find((r) => r.subject_id === s.id) || null
      return { ...s, reg, status: reg ? reg.status : 'none' }
    })

  // Grading scale
  let profileId = regs.data[0]?.profile_id
  if (!profileId) {
    const p = await supabase
      .from('assessment_profiles').select('id')
      .eq('school_id', schoolId).eq('is_default', true).maybeSingle()
    profileId = p.data?.id
  }
  let bands = []
  if (profileId) {
    const b = await supabase
      .from('grade_bands').select('*')
      .eq('profile_id', profileId)
      .order('min_score', { ascending: false })
    if (!b.error) bands = b.data
  }

  // Marks (only submitted registers count)
  const submittedIds = regs.data.filter((r) => r.status === 'submitted').map((r) => r.id)
  let marks = []
  if (submittedIds.length > 0) {
    const m = await supabase.from('learner_marks').select('*').in('register_id', submittedIds)
    if (m.error) return { problem: m.error.message }
    marks = m.data
  }

  const rows = learners.map((learner) => {
    const cells = {}
    let total = 0
    let complete = subjects.length > 0

    subjects.forEach((s) => {
      let cell = null
      if (s.status === 'submitted') {
        const mark = marks.find((x) => x.register_id === s.reg.id && x.learner_id === learner.id)
        cell = computeCell(s.reg, mark, bands)
      }
      cells[s.id] = cell
      if (!cell || cell.final === null) complete = false
      else total += cell.final
    })

    return { learner, cells, total: complete ? total : null, position: null }
  })

  const notSubmitted = subjects.filter((s) => s.status !== 'submitted')
  const ready =
    subjects.length > 0 &&
    notSubmitted.length === 0 &&
    rows.length > 0 &&
    rows.every((r) => r.total !== null)

  // Standard competition ranking: 1, 2, 2, 4
  if (ready) {
    rows.forEach((r) => {
      r.position = 1 + rows.filter((o) => Math.round(o.total * 100) > Math.round(r.total * 100)).length
    })
  }

  return { term, learners, subjects, rows, bands, ready, notSubmitted }
}