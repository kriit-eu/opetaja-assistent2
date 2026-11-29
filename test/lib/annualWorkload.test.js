import { describe, expect, it } from 'bun:test'
import { annualWorkload, syncAnnualWorkload } from '../../src/lib/annualWorkload.js'

const sample = () => ({
  studyYearCode: 'OPPEAASTA_2026_27', teacherName: 'Henno Täht', weekNrs: [1, 2],
  studyPeriods: [{ startDate: '2026-08-03T00:00:00Z', endDate: '2027-08-01T00:00:00Z' }],
  journals: [{ id: 10, studentGroups: ['TAK25'], teachers: [{ teacher: { id: 4 } }],
    hours: { MAHT_a: [2, 3], MAHT_p: [null, 4], MAHT_i: [10, 12] } }]
})

describe('annualWorkload', () => {
  it('counts group contact lessons and retains journal identity', () => {
    expect(annualWorkload(sample(), 4)).toEqual({ teacherName: 'Henno Täht', studyYear: '2026/2027', from: '2026-08-03', thru: '2027-08-01',
      groups: { TAK25: [{ journalId: 10, hours: 9, shared: false }] } })
  })
  it('marks shared journals so they can be treated separately', () => {
    const plan = sample()
    plan.journals[0].teachers.push({ teacher: { id: 5 } })
    expect(annualWorkload(plan, 4).groups.TAK25[0].shared).toBe(true)
  })
  it('rejects incomplete weeks and another teacher', () => {
    const plan = sample()
    plan.journals[0].hours.MAHT_a = [1]
    expect(() => annualWorkload(plan, 4)).toThrow()
    expect(() => annualWorkload(sample(), 5)).toThrow()
  })
  it('sends the current teacher and year only after validating the plan', async () => {
    const sent = []
    const api = { tahvel: { get: async path => {
      if (path === '/user') return { teacherId: 4 }
      if (path === '/autocomplete/studyYears') return [{ id: 748, nameEt: '2026/2027' }]
      if (path === '/lessonplans/byteacher/4/748') return sample()
      throw new Error(`Unexpected endpoint ${path}`)
    } }, kriit: { post: async (path, body) => sent.push({ path, body }) } }
    await syncAnnualWorkload(api, new Date('2026-11-29T12:00:00Z'))
    expect(sent).toHaveLength(1)
    expect(sent[0].path).toBe('/schoolyear/workload')
    expect(sent[0].body.groups.TAK25[0].hours).toBe(9)
  })
})
