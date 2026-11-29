/** Build a validated annual teaching plan for Kriit.
 * @param {object} plan Tahvel's teacher workload response.
 * @param {number} teacherId Signed-in teacher's Tahvel ID.
 * @returns {object} One plan for each group.
 */
export function annualWorkload(plan, teacherId) {
  if (!Number.isInteger(teacherId) || !Array.isArray(plan?.journals) || !Array.isArray(plan?.weekNrs) ||
      !Array.isArray(plan?.studyPeriods) || typeof plan?.teacherName !== 'string' || !plan.teacherName.trim() ||
      !/^OPPEAASTA_\d{4}_\d{2}$/.test(plan?.studyYearCode ?? '')) {
    throw new Error('Õppeaasta koormus on puudulik.')
  }
  const [, firstYear, endSuffix] = plan.studyYearCode.split('_')
  const nextYear = Number(firstYear) + 1
  if (nextYear % 100 !== Number(endSuffix)) throw new Error('Õppeaasta on vigane.')
  const periods = plan.studyPeriods.map(period => [String(period.startDate ?? '').slice(0, 10), String(period.endDate ?? '').slice(0, 10)])
  if (!periods.length || periods.some(([start, end]) => !/^\d{4}-\d\d-\d\d$/.test(start) || !/^\d{4}-\d\d-\d\d$/.test(end) || start > end)) {
    throw new Error('Õppeaasta kuupäevad on puudulikud.')
  }
  const groups = new Map()
  for (const journal of plan.journals) {
    if (!Number.isInteger(journal.id) || !Array.isArray(journal.studentGroups) || !Array.isArray(journal.teachers) ||
        !journal.hours || typeof journal.hours !== 'object' || Array.isArray(journal.hours)) {
      throw new Error('Päeviku koormus on puudulik.')
    }
    if (!journal.teachers.some(item => item.teacher?.id === teacherId)) throw new Error('Päeviku õpetaja ei ühti.')
    if (Object.keys(journal.hours ?? {}).some(type => !['MAHT_a', 'MAHT_p', 'MAHT_i'].includes(type))) {
      throw new Error('Päeviku õppeliiki ei saa arvestada.')
    }
    const hours = Object.entries(journal.hours ?? {}).filter(([type]) => type === 'MAHT_a' || type === 'MAHT_p')
    if (hours.some(([, values]) => !Array.isArray(values) || values.length !== plan.weekNrs.length ||
      values.some(value => value !== null && (!Number.isInteger(value) || value < 0)))) {
      throw new Error('Päeviku tunnid on puudulikud.')
    }
    const total = hours.flatMap(([, values]) => values).reduce((sum, value) => sum + (value ?? 0), 0)
    for (const group of journal.studentGroups) {
      if (typeof group !== 'string' || !group.trim()) throw new Error('Päeviku õpperühm puudub.')
      if (!/^TAK?\d/.test(group)) continue
      if (!groups.has(group)) groups.set(group, [])
      groups.get(group).push({ journalId: journal.id, hours: total, shared: journal.teachers.length > 1 })
    }
  }
  return {
    teacherName: plan.teacherName.trim(),
    studyYear: `${firstYear}/${nextYear}`,
    from: periods.map(p => p[0]).sort()[0],
    thru: periods.map(p => p[1]).sort().at(-1),
    groups: Object.fromEntries(groups)
  }
}

/** Send a complete workload only after reading the current signed-in teacher's plan.
 * @param {object} api Shared Tahvel and Kriit clients.
 * @param {Date} now Current time.
 * @returns {Promise<void>} Resolves after the upload.
 */
export async function syncAnnualWorkload(api, now = new Date()) {
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit' }).formatToParts(now)
  const year = Number(local.find(part => part.type === 'year')?.value)
  const month = Number(local.find(part => part.type === 'month')?.value)
  const startYear = month < 8 ? year - 1 : year
  const years = await api.tahvel.get('/autocomplete/studyYears', {}, { cache: false })
  const matches = Array.isArray(years) ? years.filter(item => item.nameEt === `${startYear}/${startYear + 1}`) : []
  const user = await api.tahvel.get('/user', {}, { cache: false })
  const teacherId = Number(user?.teacherId ?? user?.teacher)
  if (matches.length !== 1 || !Number.isInteger(teacherId) || teacherId < 1) throw new Error('Õppeaasta või õpetaja puudub.')
  const plan = await api.tahvel.get(`/lessonplans/byteacher/${teacherId}/${matches[0].id}`, {}, { cache: false })
  const workload = annualWorkload(plan, teacherId)
  if (workload.studyYear !== `${startYear}/${startYear + 1}`) throw new Error('Vale õppeaasta koormus.')
  await api.kriit.post('/schoolyear/workload', workload)
}
