/**
 * Join first and last name parts into a trimmed full name.
 * @param {string} [firstname]
 * @param {string} [lastname]
 * @returns {string}
 */
function joinNameParts(firstname, lastname) {
  return [firstname, lastname]
    .map(part => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ')
}

/**
 * Check whether a resolved student name is usable (not blank or placeholder).
 * @param {unknown} name
 * @returns {boolean}
 */
function isValidStudentName(name) {
  if (typeof name !== 'string') return false
  const trimmed = name.trim()
  return (
    trimmed.length > 0 &&
    trimmed !== 'Unknown' &&
    trimmed !== 'Unknown Student' &&
    trimmed !== 'undefined undefined'
  )
}

/**
 * Resolve a student's display name from journal student data and optional student details.
 * @param {Object} journalStudent
 * @param {Object} [studentDetails]
 * @returns {string}
 */
export function resolveStudentName(journalStudent, studentDetails = null) {
  const candidates = [
    journalStudent?.fullname,
    joinNameParts(journalStudent?.firstname, journalStudent?.lastname),
    journalStudent?.studentName,
    journalStudent?.student?.fullname,
    joinNameParts(journalStudent?.student?.firstname, journalStudent?.student?.lastname),
    studentDetails?.person?.fullname,
    joinNameParts(studentDetails?.person?.firstname, studentDetails?.person?.lastname)
  ]

  for (const candidate of candidates) {
    if (isValidStudentName(candidate)) {
      return candidate.trim()
    }
  }

  return ''
}

/**
 * Resolve student groups for a journal, preferring journalInfo.studentGroups
 * and falling back to unique group names present on journalStudents.
 * @param {Object} journalInfo
 * @param {Array} journalStudents
 * @returns {Array<string>}
 */
export function resolveJournalStudentGroups(journalInfo, journalStudents) {
  if (Array.isArray(journalInfo?.studentGroups) && journalInfo.studentGroups.length > 0) {
    return [...journalInfo.studentGroups]
  }
  if (Array.isArray(journalStudents) && journalStudents.length > 0) {
    return [...new Set(
      journalStudents
        .map(student => (typeof student?.studentGroup === 'string' ? student.studentGroup.trim() : ''))
        .filter(Boolean)
    )]
  }
  return []
}

/**
 * Build a group-filtered student roster for a journal payload sent to Kriit.
 *
 * Reuses existing resolved identities and status flags from studentMap and
 * studentDetailsMap, omits incomplete identities (missing personal code or name),
 * and deduplicates by studentPersonalCode.
 *
 * @param {Array} journalStudents - Students from /journals/{id}/journalStudents
 * @param {Object} [studentMap] - Resolved ID/personal-code/name maps
 * @param {Object} [studentDetailsMap] - Map of studentId -> { personalCode, name, isActive, isDeleted, isGraduated }
 * @param {string} [groupName] - Target studentGroup to filter by (empty string disables group filtering)
 * @returns {Array<Object>} Roster entries for Kriit
 */
export function buildJournalStudentRoster(journalStudents, studentMap = {}, studentDetailsMap = {}, groupName = '') {
  if (!Array.isArray(journalStudents) || journalStudents.length === 0) {
    return []
  }

  const targetGroup = typeof groupName === 'string' ? groupName.trim() : ''
  const roster = []
  const seenPersonalCodes = new Set()

  for (const journalStudent of journalStudents) {
    if (!journalStudent) continue

    const studentGroup = typeof journalStudent.studentGroup === 'string'
      ? journalStudent.studentGroup.trim()
      : ''

    if (targetGroup && studentGroup !== targetGroup) {
      continue
    }

    const journalStudentKey = journalStudent.id != null ? String(journalStudent.id) : null
    const studentId =
      (journalStudentKey && studentMap?.journalStudentIdToId?.[journalStudentKey]) ||
      journalStudent.studentId ||
      null
    const details = studentId != null ? studentDetailsMap?.[studentId] : null

    const rawPersonalCode =
      (studentId != null && studentMap?.idToPersonalCode?.[studentId]) ||
      details?.personalCode ||
      journalStudent.student?.idcode ||
      ''
    const studentPersonalCode = typeof rawPersonalCode === 'string' ? rawPersonalCode.trim() : ''
    if (!studentPersonalCode || seenPersonalCodes.has(studentPersonalCode)) {
      continue
    }

    const nameCandidates = [
      studentMap?.personalCodeToName?.[studentPersonalCode],
      details?.name,
      resolveStudentName(journalStudent)
    ]
    const validName = nameCandidates.find(isValidStudentName)
    if (!validName) {
      continue
    }

    let studentIsActive = true
    let studentIsDeleted = false
    let studentIsGraduated = false

    const hasExplicitStatusFlags =
      details && (
        typeof details.isActive === 'boolean' ||
        typeof details.isDeleted === 'boolean' ||
        typeof details.isGraduated === 'boolean'
      )

    if (hasExplicitStatusFlags) {
      studentIsActive = typeof details.isActive === 'boolean' ? details.isActive : true
      studentIsDeleted = Boolean(details.isDeleted)
      studentIsGraduated = Boolean(details.isGraduated)
    } else if (typeof journalStudent.status === 'string' && journalStudent.status.trim()) {
      const status = journalStudent.status.trim()
      studentIsActive = status === 'OPPURSTAATUS_O'
      studentIsDeleted = status === 'OPPURSTAATUS_K'
      studentIsGraduated = status === 'OPPURSTAATUS_L'
    }

    seenPersonalCodes.add(studentPersonalCode)
    roster.push({
      studentPersonalCode,
      studentName: validName.trim(),
      studentGroup,
      studentIsActive,
      studentIsDeleted,
      studentIsGraduated
    })
  }

  return roster
}
