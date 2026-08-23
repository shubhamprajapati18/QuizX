/**
 * Test script for Department-Based Quiz Selection and Access Eligibility Logic
 */

const DEPARTMENTS = ['DS', 'CS', 'CSE', 'IT', 'AI-ML', 'ECE'];
const TARGET_DEPARTMENTS = ['ALL', 'DS', 'CS', 'CSE', 'IT', 'AI-ML', 'ECE'];

function checkDepartmentEligibility(quizTargetDepartment, studentSelectedDepartment) {
  if (!studentSelectedDepartment || !studentSelectedDepartment.trim()) {
    return { allowed: false, message: 'Student department selection is required.' };
  }

  const normalizedStudentDept = studentSelectedDepartment.toUpperCase().trim();
  if (!DEPARTMENTS.includes(normalizedStudentDept)) {
    return { allowed: false, message: `Invalid department selected. Must be one of: ${DEPARTMENTS.join(', ')}` };
  }

  const normalizedTargetDept = (quizTargetDepartment || 'ALL').toUpperCase().trim();

  if (normalizedTargetDept === 'ALL' || normalizedTargetDept === 'ALL DEPARTMENTS') {
    return { allowed: true, message: 'Access granted. Quiz is open to All Departments.' };
  }

  if (normalizedStudentDept === normalizedTargetDept) {
    return { allowed: true, message: `Access granted for ${normalizedStudentDept} department student.` };
  }

  return {
    allowed: false,
    message: `This quiz is restricted to students from the ${normalizedTargetDept} department. You selected ${normalizedStudentDept}.`
  };
}

function runDepartmentEligibilityTests() {
  console.log('====================================================');
  console.log('  Testing Department Selection & Eligibility Logic  ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  const testCases = [
    {
      title: '1. Student fails to select a department',
      quizTarget: 'CSE',
      studentDept: '',
      expectedAllowed: false
    },
    {
      title: '2. Student selects CSE for CSE-restricted quiz',
      quizTarget: 'CSE',
      studentDept: 'CSE',
      expectedAllowed: true
    },
    {
      title: '3. Student selects IT for CSE-restricted quiz',
      quizTarget: 'CSE',
      studentDept: 'IT',
      expectedAllowed: false
    },
    {
      title: '4. Student selects DS for ALL departments quiz',
      quizTarget: 'ALL',
      studentDept: 'DS',
      expectedAllowed: true
    },
    {
      title: '5. Student selects AI-ML for AI-ML restricted quiz',
      quizTarget: 'AI-ML',
      studentDept: 'AI-ML',
      expectedAllowed: true
    },
    {
      title: '6. Student selects ECE for CS restricted quiz',
      quizTarget: 'CS',
      studentDept: 'ECE',
      expectedAllowed: false
    },
    {
      title: '7. Student selects invalid department string',
      quizTarget: 'ALL',
      studentDept: 'MECHANICAL',
      expectedAllowed: false
    }
  ];

  testCases.forEach((tc) => {
    const res = checkDepartmentEligibility(tc.quizTarget, tc.studentDept);
    const success = res.allowed === tc.expectedAllowed;
    if (success) {
      passed++;
      console.log(`[PASS] ${tc.title}`);
      console.log(`       Message: "${res.message}"\n`);
    } else {
      failed++;
      console.error(`[FAIL] ${tc.title}`);
      console.error(`       Expected allowed=${tc.expectedAllowed}, got allowed=${res.allowed}`);
      console.error(`       Message: "${res.message}"\n`);
    }
  });

  console.log('----------------------------------------------------');
  console.log(`Test Summary: ${passed} Passed, ${failed} Failed`);
  console.log('----------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runDepartmentEligibilityTests();
