import { describe, it, expect } from 'bun:test'
import {
  buildJournalStudentRoster,
  resolveJournalStudentGroups,
  resolveStudentName
} from '../../src/lib/journalStudentRoster.js'

describe('journalStudentRoster', () => {
  describe('resolveStudentName', () => {
    it('prefers fullname, then firstname + lastname, then fallbacks', () => {
      expect(resolveStudentName({ fullname: '  Mari Maasikas  ', firstname: 'M', lastname: 'M' })).toBe('Mari Maasikas')
      expect(resolveStudentName({ firstname: 'Jüri', lastname: 'Juurikas' })).toBe('Jüri Juurikas')
      expect(resolveStudentName({ studentName: 'Kati Karu' })).toBe('Kati Karu')
      expect(resolveStudentName({ student: { fullname: 'Peeter Puu' } })).toBe('Peeter Puu')
      expect(resolveStudentName({}, { person: { fullname: 'Ants Aas' } })).toBe('Ants Aas')
      expect(resolveStudentName({}, { person: { firstname: 'Liis', lastname: 'Lepp' } })).toBe('Liis Lepp')
    })

    it('returns empty string for missing or placeholder names', () => {
      expect(resolveStudentName({})).toBe('')
      expect(resolveStudentName({ fullname: '   ' })).toBe('')
      expect(resolveStudentName({ fullname: 'Unknown' })).toBe('')
      expect(resolveStudentName({ fullname: 'Unknown Student' })).toBe('')
      expect(resolveStudentName({ fullname: 'undefined undefined' })).toBe('')
    })
  })

  describe('resolveJournalStudentGroups', () => {
    it('prefers journalInfo.studentGroups when non-empty', () => {
      expect(
        resolveJournalStudentGroups(
          { studentGroups: ['TAK24', 'TAK25'] },
          [{ studentGroup: 'OTHER' }]
        )
      ).toEqual(['TAK24', 'TAK25'])
    })

    it('falls back to unique studentGroup values from journalStudents', () => {
      expect(
        resolveJournalStudentGroups(
          { studentGroups: [] },
          [
            { studentGroup: '' },
            { studentGroup: 'TAK24' },
            { studentGroup: 'TAK25' },
            { studentGroup: 'TAK24' }
          ]
        )
      ).toEqual(['TAK24', 'TAK25'])
    })

    it('returns empty array when no groups are available', () => {
      expect(resolveJournalStudentGroups({}, [])).toEqual([])
      expect(resolveJournalStudentGroups(null, null)).toEqual([])
    })
  })

  describe('buildJournalStudentRoster', () => {
    it('builds exact roster objects with resolved identities and status flags', () => {
      const journalStudents = [
        { id: 1, studentId: 101, fullname: 'Active Student', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 2, studentId: 102, fullname: 'Leave Student', studentGroup: 'TAK25', status: 'OPPURSTAATUS_A' },
        { id: 3, studentId: 103, fullname: 'Deleted Student', studentGroup: 'TAK25', status: 'OPPURSTAATUS_K' },
        { id: 4, studentId: 104, fullname: 'Graduated Student', studentGroup: 'TAK25', status: 'OPPURSTAATUS_L' }
      ]
      const studentMap = {
        journalStudentIdToId: { 1: 101, 2: 102, 3: 103, 4: 104 },
        idToPersonalCode: {
          101: '60001010001',
          102: '60001010002',
          103: '60001010003',
          104: '60001010004'
        },
        personalCodeToName: {
          '60001010001': 'Active Student',
          '60001010002': 'Leave Student',
          '60001010003': 'Deleted Student',
          '60001010004': 'Graduated Student'
        }
      }
      const studentDetailsMap = {
        101: { personalCode: '60001010001', name: 'Active Student', isActive: true, isDeleted: false, isGraduated: false },
        102: { personalCode: '60001010002', name: 'Leave Student', isActive: false, isDeleted: false, isGraduated: false },
        103: { personalCode: '60001010003', name: 'Deleted Student', isActive: false, isDeleted: true, isGraduated: false },
        104: { personalCode: '60001010004', name: 'Graduated Student', isActive: false, isDeleted: false, isGraduated: true }
      }

      const roster = buildJournalStudentRoster(journalStudents, studentMap, studentDetailsMap, 'TAK25')

      expect(roster).toEqual([
        {
          studentPersonalCode: '60001010001',
          studentName: 'Active Student',
          studentGroup: 'TAK25',
          studentIsActive: true,
          studentIsDeleted: false,
          studentIsGraduated: false
        },
        {
          studentPersonalCode: '60001010002',
          studentName: 'Leave Student',
          studentGroup: 'TAK25',
          studentIsActive: false,
          studentIsDeleted: false,
          studentIsGraduated: false
        },
        {
          studentPersonalCode: '60001010003',
          studentName: 'Deleted Student',
          studentGroup: 'TAK25',
          studentIsActive: false,
          studentIsDeleted: true,
          studentIsGraduated: false
        },
        {
          studentPersonalCode: '60001010004',
          studentName: 'Graduated Student',
          studentGroup: 'TAK25',
          studentIsActive: false,
          studentIsDeleted: false,
          studentIsGraduated: true
        }
      ])
    })

    it('filters roster strictly by target group for multigroup journals', () => {
      const journalStudents = [
        { id: 1, studentId: 101, fullname: 'Group 1 Student', studentGroup: 'TAK24', status: 'OPPURSTAATUS_O' },
        { id: 2, studentId: 102, fullname: 'Group 2 Student', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 3, studentId: 103, fullname: 'No Group Student', studentGroup: '', status: 'OPPURSTAATUS_O' }
      ]
      const studentMap = {
        journalStudentIdToId: { 1: 101, 2: 102, 3: 103 },
        idToPersonalCode: { 101: '60001010001', 102: '60001010002', 103: '60001010003' },
        personalCodeToName: {
          '60001010001': 'Group 1 Student',
          '60001010002': 'Group 2 Student',
          '60001010003': 'No Group Student'
        }
      }

      const tak24 = buildJournalStudentRoster(journalStudents, studentMap, {}, 'TAK24')
      const tak25 = buildJournalStudentRoster(journalStudents, studentMap, {}, 'TAK25')
      const unfiltered = buildJournalStudentRoster(journalStudents, studentMap, {}, '')

      expect(tak24.map(s => s.studentPersonalCode)).toEqual(['60001010001'])
      expect(tak24[0].studentGroup).toBe('TAK24')
      expect(tak25.map(s => s.studentPersonalCode)).toEqual(['60001010002'])
      expect(tak25[0].studentGroup).toBe('TAK25')
      expect(unfiltered.map(s => s.studentPersonalCode)).toEqual(['60001010001', '60001010002', '60001010003'])
    })

    it('omits incomplete identities and deduplicates by personal code', () => {
      const journalStudents = [
        null,
        { id: 1, studentId: 101, fullname: 'Valid Student', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 2, studentId: 102, fullname: 'Duplicate Personal Code', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 3, studentId: 103, fullname: 'Missing Personal Code', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 4, studentId: 104, fullname: 'Blank Personal Code', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 5, studentId: 105, fullname: '', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 6, studentId: 106, student: { idcode: '60001010006' }, studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' },
        { id: 7, fullname: 'No StudentId At All', studentGroup: 'TAK25', status: 'OPPURSTAATUS_O' }
      ]
      const studentMap = {
        journalStudentIdToId: { 1: 101, 2: 102, 3: 103, 4: 104, 5: 105, 6: 106 },
        idToPersonalCode: {
          101: '60001010001',
          102: '60001010001',
          104: '   ',
          105: '60001010005',
          106: '60001010006'
        },
        personalCodeToName: {
          '60001010001': 'Valid Student',
          '60001010005': 'undefined undefined',
          '60001010006': 'Unknown'
        }
      }

      const roster = buildJournalStudentRoster(journalStudents, studentMap, {}, 'TAK25')

      expect(roster).toEqual([
        {
          studentPersonalCode: '60001010001',
          studentName: 'Valid Student',
          studentGroup: 'TAK25',
          studentIsActive: true,
          studentIsDeleted: false,
          studentIsGraduated: false
        }
      ])
    })

    it('derives status flags from journalStudent.status when details map has no flags, and defaults to active otherwise', () => {
      const journalStudents = [
        { id: 1, studentId: 101, fullname: 'Graduated Fallback', studentGroup: 'TAK25', status: 'OPPURSTAATUS_L', student: { idcode: '60001010001' } },
        { id: 2, studentId: 102, fullname: 'Default Active', studentGroup: 'TAK25', student: { idcode: '60001010002' } }
      ]

      const roster = buildJournalStudentRoster(journalStudents, {}, {}, 'TAK25')

      expect(roster).toEqual([
        {
          studentPersonalCode: '60001010001',
          studentName: 'Graduated Fallback',
          studentGroup: 'TAK25',
          studentIsActive: false,
          studentIsDeleted: false,
          studentIsGraduated: true
        },
        {
          studentPersonalCode: '60001010002',
          studentName: 'Default Active',
          studentGroup: 'TAK25',
          studentIsActive: true,
          studentIsDeleted: false,
          studentIsGraduated: false
        }
      ])
    })

    it('returns empty array for empty or non-array journalStudents', () => {
      expect(buildJournalStudentRoster([], {}, {}, 'TAK25')).toEqual([])
      expect(buildJournalStudentRoster(null, {}, {}, 'TAK25')).toEqual([])
      expect(buildJournalStudentRoster(undefined, {}, {}, 'TAK25')).toEqual([])
    })
  })
})
