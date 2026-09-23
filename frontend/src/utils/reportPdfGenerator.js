import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  detectDepartment,
  CANONICAL_DEPARTMENTS,
  CANONICAL_CODES,
} from "./departmentNormalizer";

/**
 * Format a date nicely (e.g. "23 September 2026")
 */
function formatDate(dateInput) {
  if (!dateInput) return new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    return d.toLocaleDateString("en-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  }
}

/**
 * Sanitize filename
 */
function sanitizeFileName(name) {
  return (name || "Quiz")
    .replace(/[^a-zA-Z0-9_\-\s]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * Off-screen canvas helper: Passed vs Failed Doughnut Chart
 */
function renderPieChartCanvas({ passed, failed, total }) {
  const width = 560;
  const height = 300;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Border card box
  ctx.strokeStyle = "#E4E4E7";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Card Title
  ctx.fillStyle = "#18181B";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("RESULT DISTRIBUTION", 30, 42);

  ctx.fillStyle = "#71717A";
  ctx.font = "13px sans-serif";
  ctx.fillText("Pass vs. Fail status of participating students", 30, 62);

  const centerX = 160;
  const centerY = 175;
  const outerRadius = 85;
  const innerRadius = 45;

  const passPct = total > 0 ? (passed / total) : 0;
  const failPct = total > 0 ? (failed / total) : 0;

  if (total === 0) {
    // Empty state doughnut
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerRadius, 0, Math.PI * 2);
    ctx.arc(centerX, centerY, innerRadius, Math.PI * 2, 0, true);
    ctx.fillStyle = "#E4E4E7";
    ctx.fill();

    ctx.fillStyle = "#71717A";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("No Data", centerX, centerY + 5);
  } else {
    // Slice 1: Passed (Emerald)
    const passAngle = passPct * Math.PI * 2;
    const startAngle = -Math.PI / 2;
    const passEndAngle = startAngle + passAngle;

    if (passPct > 0) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, outerRadius, startAngle, passEndAngle);
      ctx.arc(centerX, centerY, innerRadius, passEndAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = "#10B981"; // Emerald green
      ctx.fill();
    }

    // Slice 2: Failed (Rose/Coral)
    if (failPct > 0) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, outerRadius, passEndAngle, startAngle + Math.PI * 2);
      ctx.arc(centerX, centerY, innerRadius, startAngle + Math.PI * 2, passEndAngle, true);
      ctx.closePath();
      ctx.fillStyle = "#F43F5E"; // Rose
      ctx.fill();
    }

    // Center text
    ctx.fillStyle = "#18181B";
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    const passRateDisplay = `${Math.round(passPct * 100)}%`;
    ctx.fillText(passRateDisplay, centerX, centerY + 2);

    ctx.fillStyle = "#71717A";
    ctx.font = "11px sans-serif";
    ctx.fillText("Pass Rate", centerX, centerY + 18);
  }

  // Legend on right side
  ctx.textAlign = "left";
  const legendX = 310;
  let legendY = 120;

  // Passed Legend
  ctx.fillStyle = "#10B981";
  ctx.fillRect(legendX, legendY - 14, 16, 16);
  ctx.fillStyle = "#18181B";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("Passed (≥ 50%)", legendX + 26, legendY);

  ctx.fillStyle = "#52525B";
  ctx.font = "14px sans-serif";
  const passStr = `${passed} Students  (${Math.round(passPct * 100)}%)`;
  ctx.fillText(passStr, legendX + 26, legendY + 22);

  legendY += 60;

  // Failed Legend
  ctx.fillStyle = "#F43F5E";
  ctx.fillRect(legendX, legendY - 14, 16, 16);
  ctx.fillStyle = "#18181B";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("Failed (< 50%)", legendX + 26, legendY);

  ctx.fillStyle = "#52525B";
  ctx.font = "14px sans-serif";
  const failStr = `${failed} Students  (${Math.round(failPct * 100)}%)`;
  ctx.fillText(failStr, legendX + 26, legendY + 22);

  // Total summary below legend
  legendY += 50;
  ctx.strokeStyle = "#F4F4F5";
  ctx.beginPath();
  ctx.moveTo(legendX, legendY - 15);
  ctx.lineTo(width - 40, legendY - 15);
  ctx.stroke();

  ctx.fillStyle = "#71717A";
  ctx.font = "13px sans-serif";
  ctx.fillText(`Total Assessed: ${total} Students`, legendX, legendY + 5);

  return canvas.toDataURL("image/png");
}

/**
 * Off-screen canvas helper: Performance Distribution Histogram
 */
function renderDistributionChartCanvas(scoreDistribution, total) {
  const width = 640;
  const height = 300;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Border card box
  ctx.strokeStyle = "#E4E4E7";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Card Title
  ctx.fillStyle = "#18181B";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("SCORE DISTRIBUTION", 30, 42);

  ctx.fillStyle = "#71717A";
  ctx.font = "13px sans-serif";
  ctx.fillText("Student density across percentage brackets", 30, 62);

  const brackets = [
    { label: "90–100%", count: scoreDistribution["90-100%"] || 0, color: "#10B981" },
    { label: "80–89%", count: scoreDistribution["80-89%"] || 0, color: "#34D399" },
    { label: "70–79%", count: scoreDistribution["70-79%"] || 0, color: "#60A5FA" },
    { label: "60–69%", count: scoreDistribution["60-69%"] || 0, color: "#818CF8" },
    { label: "50–59%", count: scoreDistribution["50-59%"] || 0, color: "#FBBF24" },
    { label: "40–49%", count: scoreDistribution["40-49%"] || 0, color: "#FB923C" },
    { label: "< 40%", count: scoreDistribution["<40%"] || 0, color: "#F43F5E" },
  ];

  const maxCount = Math.max(1, ...brackets.map((b) => b.count));
  const chartLeft = 50;
  const chartBottom = 245;
  const chartTop = 95;
  const chartHeight = chartBottom - chartTop;
  const chartWidth = width - chartLeft - 40;
  const barWidth = Math.floor(chartWidth / brackets.length) - 16;

  // Grid lines (horizontal)
  ctx.strokeStyle = "#F4F4F5";
  ctx.lineWidth = 1;
  const gridSteps = 4;
  ctx.fillStyle = "#A1A1AA";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "right";

  for (let i = 0; i <= gridSteps; i++) {
    const val = Math.round((maxCount / gridSteps) * i);
    const y = chartBottom - (chartHeight / gridSteps) * i;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartLeft + chartWidth, y);
    ctx.stroke();
    ctx.fillText(String(val), chartLeft - 8, y + 4);
  }

  // Draw Bars
  brackets.forEach((bracket, index) => {
    const x = chartLeft + index * (barWidth + 16) + 10;
    const barH = maxCount > 0 ? (bracket.count / maxCount) * chartHeight : 0;
    const y = chartBottom - barH;

    // Bar rectangle
    ctx.fillStyle = bracket.color;
    ctx.fillRect(x, y, barWidth, barH);

    // Value above bar
    ctx.fillStyle = "#18181B";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    if (bracket.count > 0) {
      ctx.fillText(String(bracket.count), x + barWidth / 2, y - 6);
    } else {
      ctx.fillStyle = "#A1A1AA";
      ctx.fillText("0", x + barWidth / 2, chartBottom - 6);
    }

    // X-axis label
    ctx.fillStyle = "#52525B";
    ctx.font = "11px sans-serif";
    ctx.fillText(bracket.label, x + barWidth / 2, chartBottom + 18);
  });

  return canvas.toDataURL("image/png");
}

/**
 * Off-screen canvas helper: Department Comparison Bar Chart
 */
function renderDepartmentBarChartCanvas(departmentStats) {
  const count = departmentStats.length;
  const height = Math.max(220, 90 + count * 42);
  const width = 640;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Border card box
  ctx.strokeStyle = "#E4E4E7";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Card Title
  ctx.fillStyle = "#18181B";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("DEPARTMENT PERFORMANCE COMPARISON", 30, 42);

  ctx.fillStyle = "#71717A";
  ctx.font = "13px sans-serif";
  ctx.fillText("Average Percentage scored across participating departments", 30, 62);

  const startY = 95;
  const barHeight = 22;
  const maxBarWidth = 360;
  const labelX = 30;
  const barStartX = 140;

  departmentStats.forEach((dept, index) => {
    const y = startY + index * 40;
    const avg = Number(dept.avgPercentage || 0);
    const barW = Math.min(maxBarWidth, Math.max(6, (avg / 100) * maxBarWidth));

    // Department Code Label
    ctx.fillStyle = "#18181B";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(dept.code || dept.shortName, labelX, y + 16);

    // Subtle background track
    ctx.fillStyle = "#F4F4F5";
    ctx.fillRect(barStartX, y, maxBarWidth, barHeight);

    // Actual Progress Bar
    ctx.fillStyle = avg >= 75 ? "#10B981" : avg >= 50 ? "#3B82F6" : "#F43F5E";
    ctx.fillRect(barStartX, y, barW, barHeight);

    // Percentage Text on right
    ctx.fillStyle = "#18181B";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${avg.toFixed(1)}% (${dept.count} std)`, barStartX + maxBarWidth + 14, y + 16);
  });

  return canvas.toDataURL("image/png");
}

/**
 * Main PDF Generation Engine
 *
 * @param {Object} options
 * @param {Object} options.quiz - Quiz object
 * @param {Array} options.results - Array of student results/attempts
 * @param {Object} options.analytics - Optional pre-computed analytics payload from api.results.getAnalytics
 * @param {Object} options.facultyUser - Current faculty profile or info
 */
export async function generateQuizReportPdf({ quiz, results = [], analytics = null, facultyUser = null }) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginLeft = 14;
  const marginRight = 14;
  const contentWidth = pageWidth - marginLeft - marginRight;

  // 1. Data Normalization & Processing
  const attemptedResults = results.filter((r) => r.is_attempted !== false);
  const totalStudents = results.length;
  const attemptedCount = attemptedResults.length;

  // Department Aggregation & Normalization
  const deptCountMap = {};
  const processedStudents = results.map((r) => {
    const rawDept = r.department || "";
    const detected = detectDepartment(rawDept);
    const canonicalCode = detected.code || rawDept.toUpperCase().trim() || "GENERAL";
    const canonicalMeta = CANONICAL_DEPARTMENTS[canonicalCode] || { name: canonicalCode, code: canonicalCode };

    deptCountMap[canonicalCode] = (deptCountMap[canonicalCode] || 0) + 1;

    return {
      ...r,
      canonicalDepartment: canonicalCode,
      departmentFullName: canonicalMeta.name,
      scoreNum: Number(r.total_score || 0),
      maxScoreNum: Number(r.max_score || quiz?.total_marks || 0),
      pctNum: Number(r.percentage || 0),
      isPass: r.is_attempted !== false && Number(r.percentage || 0) >= 50,
    };
  });

  // Sort by rank / score descending
  processedStudents.sort((a, b) => {
    if (b.scoreNum !== a.scoreNum) return b.scoreNum - a.scoreNum;
    return b.pctNum - a.pctNum;
  });

  // Department Single vs Multiple Detection
  const uniqueDepts = Object.keys(deptCountMap).filter((d) => d && d !== "N/A");
  const isSingleDepartment = uniqueDepts.length === 1;
  const singleDeptCode = isSingleDepartment ? uniqueDepts[0] : null;
  const singleDeptInfo = singleDeptCode ? (CANONICAL_DEPARTMENTS[singleDeptCode] || { code: singleDeptCode, name: singleDeptCode }) : null;

  // Statistical Calculations
  const passedStudents = processedStudents.filter((s) => s.isPass);
  const failedStudents = processedStudents.filter((s) => !s.isPass);
  const passedCount = passedStudents.length;
  const failedCount = failedStudents.length;
  const passRate = totalStudents > 0 ? Math.round((passedCount / totalStudents) * 100) : 0;

  const totalScoreSum = attemptedResults.reduce((acc, s) => acc + Number(s.total_score || 0), 0);
  const totalPctSum = attemptedResults.reduce((acc, s) => acc + Number(s.percentage || 0), 0);
  const avgScore = attemptedCount > 0 ? (totalScoreSum / attemptedCount).toFixed(1) : "0.0";
  const avgPct = attemptedCount > 0 ? (totalPctSum / attemptedCount).toFixed(1) : "0.0";

  const highestScore = attemptedCount > 0 ? Math.max(...attemptedResults.map((s) => Number(s.total_score || 0))) : 0;
  const lowestScore = attemptedCount > 0 ? Math.min(...attemptedResults.map((s) => Number(s.total_score || 0))) : 0;
  const maxPossibleMarks = quiz?.total_marks || (attemptedResults.length > 0 ? attemptedResults[0].max_score : 100) || 100;

  // Distribution Brackets
  const scoreDistribution = {
    "90-100%": 0,
    "80-89%": 0,
    "70-79%": 0,
    "60-69%": 0,
    "50-59%": 0,
    "40-49%": 0,
    "<40%": 0,
  };

  attemptedResults.forEach((s) => {
    const p = Number(s.percentage || 0);
    if (p >= 90) scoreDistribution["90-100%"]++;
    else if (p >= 80) scoreDistribution["80-89%"]++;
    else if (p >= 70) scoreDistribution["70-79%"]++;
    else if (p >= 60) scoreDistribution["60-69%"]++;
    else if (p >= 50) scoreDistribution["50-59%"]++;
    else if (p >= 40) scoreDistribution["40-49%"]++;
    else scoreDistribution["<40%"]++;
  });

  // Department-wise Stats Breakdown
  const deptStatsList = uniqueDepts.map((dCode) => {
    const stds = processedStudents.filter((s) => s.canonicalDepartment === dCode);
    const count = stds.length;
    const passedInDept = stds.filter((s) => s.isPass).length;
    const failedInDept = count - passedInDept;
    const deptScoreSum = stds.reduce((acc, s) => acc + s.scoreNum, 0);
    const deptPctSum = stds.reduce((acc, s) => acc + s.pctNum, 0);
    const deptAvgScore = count > 0 ? (deptScoreSum / count).toFixed(1) : "0.0";
    const deptAvgPct = count > 0 ? (deptPctSum / count).toFixed(1) : "0.0";
    const deptPassRate = count > 0 ? Math.round((passedInDept / count) * 100) : 0;
    const info = CANONICAL_DEPARTMENTS[dCode] || { code: dCode, name: dCode };

    return {
      code: dCode,
      name: info.name,
      count,
      passed: passedInDept,
      failed: failedInDept,
      avgScore: deptAvgScore,
      avgPercentage: deptAvgPct,
      passRate: deptPassRate,
    };
  });

  // Sort departments by student count descending
  deptStatsList.sort((a, b) => b.count - a.count);

  let currentY = 16;

  // -------------------------------------------------------------
  // 2. PAGE 1: HEADER SECTION
  // -------------------------------------------------------------
  // Header Top Bar: QuizX Brand mark + Report Title
  doc.setFillColor(24, 24, 27); // Dark zinc #18181B
  doc.roundedRect(marginLeft, currentY, contentWidth, 22, 2, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("QUIZX ACADEMIC ASSESSMENT REPORT", marginLeft + 8, currentY + 9);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(212, 212, 216); // Zinc 300
  doc.text("Comprehensive Performance Analytics & Institutional Evaluation", marginLeft + 8, currentY + 16);

  // Right-aligned report label & date
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(244, 244, 245);
  doc.text("OFFICIAL REPORT", pageWidth - marginRight - 8, currentY + 9, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(212, 212, 216);
  doc.text(formatDate(new Date()), pageWidth - marginRight - 8, currentY + 16, { align: "right" });

  currentY += 28;

  // Quiz Title & Department Prominence Banner
  doc.setTextColor(24, 24, 27);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const quizTitleText = quiz?.title || "Quiz Performance Report";
  doc.text(quizTitleText, marginLeft, currentY);

  currentY += 6;

  // Subtitle / Department highlight
  if (isSingleDepartment && singleDeptInfo) {
    // CASE A: Single Department prominent callout
    doc.setFillColor(244, 244, 245); // Light zinc #F4F4F5
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(marginLeft, currentY, contentWidth, 10, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(39, 39, 42);
    doc.text("Department:", marginLeft + 4, currentY + 6.5);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(24, 24, 27);
    doc.text(
      `${singleDeptInfo.code} — ${singleDeptInfo.name}  (${totalStudents} participating student${totalStudents === 1 ? "" : "s"})`,
      marginLeft + 26,
      currentY + 6.5
    );

    currentY += 15;
  } else if (uniqueDepts.length > 1) {
    // CASE B: Multiple Departments badge banner
    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(marginLeft, currentY, contentWidth, 10, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(39, 39, 42);
    doc.text("Participating Departments:", marginLeft + 4, currentY + 6.5);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(24, 24, 27);
    const deptsBulletStr = uniqueDepts.join("  •  ");
    doc.text(
      `${deptsBulletStr}  (${uniqueDepts.length} Departments, ${totalStudents} Total Students)`,
      marginLeft + 48,
      currentY + 6.5
    );

    currentY += 15;
  } else {
    currentY += 4;
  }

  // -------------------------------------------------------------
  // 3. QUIZ INFORMATION CARD (Metadata Grid)
  // -------------------------------------------------------------
  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(marginLeft, currentY, contentWidth, 24, 2, 2, "FD");

  const colW = contentWidth / 4;

  // Col 1: Quiz Code & Duration
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text("QUIZ CODE", marginLeft + 4, currentY + 7);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(quiz?.quiz_code || "N/A", marginLeft + 4, currentY + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(`Duration: ${quiz?.duration_minutes || 30} mins`, marginLeft + 4, currentY + 20);

  // Col 2: Faculty / Evaluator
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text("FACULTY / CREATOR", marginLeft + colW + 4, currentY + 7);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  const facultyName = facultyUser?.name || facultyUser?.full_name || "Quiz Faculty";
  doc.text(facultyName.length > 20 ? facultyName.slice(0, 19) + "..." : facultyName, marginLeft + colW + 4, currentY + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(facultyUser?.institution || "Academic Department", marginLeft + colW + 4, currentY + 20);

  // Col 3: Date Conducted / Generated
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text("CONDUCTED ON", marginLeft + colW * 2 + 4, currentY + 7);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(formatDate(quiz?.created_at || quiz?.start_time), marginLeft + colW * 2 + 4, currentY + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(`Total Questions: ${analytics?.questions?.length || quiz?.questions_count || "—"}`, marginLeft + colW * 2 + 4, currentY + 20);

  // Col 4: Maximum Marks
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text("TOTAL MARKS", marginLeft + colW * 3 + 4, currentY + 7);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(`${maxPossibleMarks} Marks`, marginLeft + colW * 3 + 4, currentY + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text("Passing Threshold: 50%", marginLeft + colW * 3 + 4, currentY + 20);

  currentY += 30;

  // -------------------------------------------------------------
  // 4. PERFORMANCE SUMMARY METRIC CARDS (2 rows x 3 columns)
  // -------------------------------------------------------------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text("PERFORMANCE SUMMARY", marginLeft, currentY);

  currentY += 4;

  const cardW = (contentWidth - 8) / 3;
  const cardH = 18;

  const kpisRow1 = [
    { label: "TOTAL ASSESSED", value: `${totalStudents}`, sub: `${attemptedCount} Attempted`, color: [24, 24, 27] },
    { label: "STUDENTS PASSED", value: `${passedCount}`, sub: `Rate: ${passRate}%`, color: [16, 185, 129] },
    { label: "STUDENTS FAILED", value: `${failedCount}`, sub: `Rate: ${100 - passRate}%`, color: [244, 63, 94] },
  ];

  const kpisRow2 = [
    { label: "AVERAGE PERCENTAGE", value: `${avgPct}%`, sub: `Score: ${avgScore} / ${maxPossibleMarks}`, color: [39, 39, 42] },
    { label: "HIGHEST SCORE", value: `${highestScore} / ${maxPossibleMarks}`, sub: `Best in cohort`, color: [16, 185, 129] },
    { label: "LOWEST SCORE", value: `${lowestScore} / ${maxPossibleMarks}`, sub: `Minimum scored`, color: [244, 63, 94] },
  ];

  // Draw Row 1
  kpisRow1.forEach((kpi, idx) => {
    const x = marginLeft + idx * (cardW + 4);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(x, currentY, cardW, cardH, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(kpi.label, x + 4, currentY + 5.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, x + 4, currentY + 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text(kpi.sub, x + 4, currentY + 16);
  });

  currentY += cardH + 4;

  // Draw Row 2
  kpisRow2.forEach((kpi, idx) => {
    const x = marginLeft + idx * (cardW + 4);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(x, currentY, cardW, cardH, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(kpi.label, x + 4, currentY + 5.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, x + 4, currentY + 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text(kpi.sub, x + 4, currentY + 16);
  });

  currentY += cardH + 8;

  // -------------------------------------------------------------
  // 5. CHARTS ROW: PIE (PASS/FAIL) + SCORE DISTRIBUTION
  // -------------------------------------------------------------
  const chartImgW = (contentWidth - 6) / 2;
  const chartImgH = 50;

  try {
    const pieDataUrl = renderPieChartCanvas({
      passed: passedCount,
      failed: failedCount,
      total: totalStudents,
    });
    doc.addImage(pieDataUrl, "PNG", marginLeft, currentY, chartImgW, chartImgH);

    const distDataUrl = renderDistributionChartCanvas(scoreDistribution, totalStudents);
    doc.addImage(distDataUrl, "PNG", marginLeft + chartImgW + 6, currentY, chartImgW, chartImgH);

    currentY += chartImgH + 10;
  } catch (err) {
    console.error("Chart generation error:", err);
    currentY += 10;
  }

  // -------------------------------------------------------------
  // 6. TOP 5 PERFORMERS TABLE (PAGE 1 BOTTOM)
  // -------------------------------------------------------------
  const topPerformers = processedStudents.filter((s) => s.is_attempted !== false).slice(0, 5);

  if (topPerformers.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text("COHORT TOP PERFORMERS", marginLeft, currentY);

    currentY += 3;

    const topHeaders = isSingleDepartment
      ? [["Rank", "Student Name", "Roll Number", "Score", "Percentage", "Result"]]
      : [["Rank", "Student Name", "Roll Number", "Department", "Score", "Percentage", "Result"]];

    const topRows = topPerformers.map((s, idx) => {
      const row = [
        `#${idx + 1}`,
        s.participant_name || "N/A",
        s.roll_number || "N/A",
      ];
      if (!isSingleDepartment) {
        row.push(s.canonicalDepartment || "N/A");
      }
      row.push(
        `${s.scoreNum} / ${s.maxScoreNum}`,
        `${s.pctNum}%`,
        s.isPass ? "PASSED" : "FAILED"
      );
      return row;
    });

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginLeft, right: marginRight },
      head: topHeaders,
      body: topRows,
      theme: "plain",
      headStyles: {
        fillColor: [244, 244, 245],
        textColor: [39, 39, 42],
        fontStyle: "bold",
        fontSize: 7.5,
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: [24, 24, 27],
      },
      columnStyles: {
        0: { cellWidth: 16, halign: "center", fontStyle: "bold" },
        1: { cellWidth: isSingleDepartment ? 60 : 45, fontStyle: "bold" },
        2: { cellWidth: 30 },
      },
      styles: {
        cellPadding: 2,
        lineColor: [228, 228, 231],
        lineWidth: 0.2,
      },
      didParseCell: (data) => {
        // Green text for PASSED
        if (data.column.index === (isSingleDepartment ? 5 : 6)) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.textColor = [16, 185, 129];
        }
      },
    });

    currentY = doc.lastAutoTable.finalY + 10;
  }

  // -------------------------------------------------------------
  // 7. PAGE 2: DEPARTMENT-WISE PERFORMANCE (IF MULTI-DEPARTMENT)
  // -------------------------------------------------------------
  if (!isSingleDepartment && deptStatsList.length > 1) {
    doc.addPage();
    currentY = 20;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(24, 24, 27);
    doc.text("DEPARTMENT-WISE PERFORMANCE BREAKDOWN", marginLeft, currentY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text("Comparative analysis across all participating academic departments", marginLeft, currentY + 5);

    currentY += 9;

    const deptHeaders = [["Department", "Department Full Name", "Students", "Passed", "Failed", "Avg. Score", "Avg. %", "Pass Rate"]];
    const deptRows = deptStatsList.map((d) => [
      d.code,
      d.name,
      d.count,
      d.passed,
      d.failed,
      `${d.avgScore} / ${maxPossibleMarks}`,
      `${d.avgPercentage}%`,
      `${d.passRate}%`,
    ]);

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginLeft, right: marginRight },
      head: deptHeaders,
      body: deptRows,
      theme: "striped",
      headStyles: {
        fillColor: [24, 24, 27],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [39, 39, 42],
      },
      columnStyles: {
        0: { fontStyle: "bold", cellWidth: 22 },
        1: { cellWidth: 55 },
        2: { halign: "center" },
        3: { halign: "center", textColor: [16, 185, 129] },
        4: { halign: "center", textColor: [244, 63, 94] },
        5: { halign: "center" },
        6: { halign: "center", fontStyle: "bold" },
        7: { halign: "center", fontStyle: "bold" },
      },
      styles: {
        cellPadding: 2.5,
        lineColor: [228, 228, 231],
        lineWidth: 0.2,
      },
    });

    currentY = doc.lastAutoTable.finalY + 8;

    // Department Comparison Bar Chart
    try {
      const deptBarDataUrl = renderDepartmentBarChartCanvas(deptStatsList);
      const barH = Math.min(65, 30 + deptStatsList.length * 7);
      doc.addImage(deptBarDataUrl, "PNG", marginLeft, currentY, contentWidth, barH);
      currentY += barH + 12;
    } catch (err) {
      console.error("Dept bar chart error:", err);
      currentY += 8;
    }
  }

  // -------------------------------------------------------------
  // 8. QUESTION-WISE ACCURACY & DIFFICULTY ANALYSIS (IF AVAILABLE)
  // -------------------------------------------------------------
  const questionsList = analytics?.questions || analytics?.question_stats || [];
  if (questionsList.length > 0) {
    // If remaining space on page is small, start new page
    if (currentY > pageHeight - 90) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(24, 24, 27);
    doc.text("QUESTION-WISE ITEM DIFFICULTY & ACCURACY", marginLeft, currentY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text("Evaluation of question quality, student comprehension, and difficult topics", marginLeft, currentY + 5);

    currentY += 10;

    // Find easiest and most challenging question
    const sortedQuestions = [...questionsList].sort((a, b) => {
      const accA = a.accuracy_rate ?? a.accuracy ?? 0;
      const accB = b.accuracy_rate ?? b.accuracy ?? 0;
      return accB - accA;
    });

    const easiestQ = sortedQuestions[0];
    const hardestQ = sortedQuestions[sortedQuestions.length - 1];

    if (easiestQ && hardestQ) {
      const boxW = (contentWidth - 6) / 2;
      const boxH = 16;

      // Easiest Question Callout
      doc.setFillColor(240, 253, 244); // Light emerald #F0FDF4
      doc.setDrawColor(187, 247, 208);
      doc.roundedRect(marginLeft, currentY, boxW, boxH, 1.5, 1.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(22, 101, 52);
      doc.text("HIGHEST ACCURACY QUESTION", marginLeft + 4, currentY + 5.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(24, 24, 27);
      const accHigh = easiestQ.accuracy_rate ?? easiestQ.accuracy ?? 0;
      doc.text(
        `Q${questionsList.indexOf(easiestQ) + 1}: ${accHigh}% accuracy (${easiestQ.correct_count || "—"} correct)`,
        marginLeft + 4,
        currentY + 11
      );

      // Hardest Question Callout
      doc.setFillColor(255, 241, 242); // Light rose #FFF1F2
      doc.setDrawColor(254, 205, 211);
      doc.roundedRect(marginLeft + boxW + 6, currentY, boxW, boxH, 1.5, 1.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(159, 18, 57);
      doc.text("MOST CHALLENGING QUESTION", marginLeft + boxW + 10, currentY + 5.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(24, 24, 27);
      const accLow = hardestQ.accuracy_rate ?? hardestQ.accuracy ?? 0;
      doc.text(
        `Q${questionsList.indexOf(hardestQ) + 1}: ${accLow}% accuracy (${hardestQ.correct_count || "—"} correct)`,
        marginLeft + boxW + 10,
        currentY + 11
      );

      currentY += boxH + 6;
    }

    // Question Stats Table
    const qHeaders = [["Q#", "Question Excerpt", "Answered", "Correct", "Incorrect", "Accuracy", "Difficulty"]];
    const qRows = questionsList.map((q, idx) => {
      const textClean = (q.question_text || "").replace(/\s+/g, " ");
      const textShort = textClean.length > 55 ? textClean.slice(0, 52) + "..." : textClean;
      const acc = q.accuracy_rate ?? q.accuracy ?? 0;
      const answered = q.total_answered ?? totalStudents;
      const correct = q.correct_count ?? Math.round((acc / 100) * answered);
      const incorrect = Math.max(0, answered - correct);
      const diff = acc >= 75 ? "Easy" : acc >= 50 ? "Moderate" : "Challenging";

      return [`Q${idx + 1}`, textShort, answered, correct, incorrect, `${acc}%`, diff];
    });

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginLeft, right: marginRight },
      head: qHeaders,
      body: qRows,
      theme: "plain",
      headStyles: {
        fillColor: [244, 244, 245],
        textColor: [39, 39, 42],
        fontStyle: "bold",
        fontSize: 7.5,
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: [24, 24, 27],
      },
      columnStyles: {
        0: { cellWidth: 12, fontStyle: "bold", halign: "center" },
        1: { cellWidth: 70 },
        2: { halign: "center" },
        3: { halign: "center", textColor: [16, 185, 129] },
        4: { halign: "center", textColor: [244, 63, 94] },
        5: { halign: "center", fontStyle: "bold" },
        6: { halign: "center" },
      },
      styles: {
        cellPadding: 2,
        lineColor: [228, 228, 231],
        lineWidth: 0.2,
      },
      didParseCell: (data) => {
        if (data.column.index === 6 && data.section === "body") {
          const val = data.cell.raw;
          if (val === "Easy") data.cell.styles.textColor = [16, 185, 129];
          else if (val === "Challenging") data.cell.styles.textColor = [244, 63, 94];
        }
      },
    });

    currentY = doc.lastAutoTable.finalY + 12;
  }

  // -------------------------------------------------------------
  // 9. DETAILED STUDENT RESULTS TABLE (WITH AUTO-PAGINATION)
  // -------------------------------------------------------------
  // Always start detailed student results on a clean page unless empty
  doc.addPage();
  currentY = 20;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(24, 24, 27);
  doc.text("DETAILED STUDENT RESULTS ROSTER", marginLeft, currentY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Comprehensive candidate-level scores, percentages, and outcomes (${totalStudents} candidate records)`,
    marginLeft,
    currentY + 5
  );

  currentY += 9;

  if (processedStudents.length === 0) {
    // Empty state message
    doc.setFillColor(244, 244, 245);
    doc.roundedRect(marginLeft, currentY, contentWidth, 24, 2, 2, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(113, 113, 122);
    doc.text("No student submissions are available for this quiz.", marginLeft + 8, currentY + 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("Once students complete and submit their attempts, their verified scores will appear here.", marginLeft + 8, currentY + 18);
  } else {
    // Columns definition: Department column ONLY present if multiple departments
    const tableHeaders = isSingleDepartment
      ? [["Rank", "Student Name", "Roll Number", "Score", "Percentage", "Result", "Submitted"]]
      : [["Rank", "Student Name", "Roll Number", "Dept", "Score", "Percentage", "Result", "Submitted"]];

    const tableRows = processedStudents.map((s, index) => {
      const isAttempted = s.is_attempted !== false;
      const rankDisplay = isAttempted ? `#${index + 1}` : "—";
      const scoreDisplay = isAttempted ? `${s.scoreNum} / ${s.maxScoreNum}` : "0 / " + s.maxScoreNum;
      const pctDisplay = isAttempted ? `${s.pctNum}%` : "0%";
      const resultDisplay = !isAttempted ? "NOT ATTEMPTED" : s.isPass ? "PASSED" : "FAILED";
      const dateDisplay = s.created_at ? new Date(s.created_at).toLocaleDateString([], { month: "short", day: "numeric" }) : "—";

      const row = [
        rankDisplay,
        s.participant_name || "Anonymous Student",
        s.roll_number || "N/A",
      ];

      if (!isSingleDepartment) {
        row.push(s.canonicalDepartment || "N/A");
      }

      row.push(scoreDisplay, pctDisplay, resultDisplay, dateDisplay);
      return row;
    });

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginLeft, right: marginRight, top: 20, bottom: 20 },
      head: tableHeaders,
      body: tableRows,
      theme: "striped",
      showHead: "everyPage", // Crucial: Repeats table header on every page break
      headStyles: {
        fillColor: [24, 24, 27], // Dark Zinc
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: [39, 39, 42],
      },
      columnStyles: {
        0: { cellWidth: 14, halign: "center", fontStyle: "bold" },
        1: { cellWidth: isSingleDepartment ? 56 : 42, fontStyle: "bold" },
        2: { cellWidth: 28 },
        ...(isSingleDepartment
          ? {
              3: { cellWidth: 24, halign: "center" },
              4: { cellWidth: 22, halign: "center", fontStyle: "bold" },
              5: { cellWidth: 24, halign: "center", fontStyle: "bold" },
              6: { cellWidth: 20, halign: "center" },
            }
          : {
              3: { cellWidth: 18, halign: "center", fontStyle: "bold" },
              4: { cellWidth: 22, halign: "center" },
              5: { cellWidth: 20, halign: "center", fontStyle: "bold" },
              6: { cellWidth: 24, halign: "center", fontStyle: "bold" },
              7: { cellWidth: 18, halign: "center" },
            }),
      },
      styles: {
        cellPadding: 2.2,
        lineColor: [228, 228, 231],
        lineWidth: 0.2,
      },
      didParseCell: (data) => {
        const resultColIdx = isSingleDepartment ? 5 : 6;
        if (data.column.index === resultColIdx && data.section === "body") {
          const status = data.cell.raw;
          if (status === "PASSED") {
            data.cell.styles.textColor = [16, 185, 129]; // Emerald
          } else if (status === "FAILED") {
            data.cell.styles.textColor = [244, 63, 94]; // Rose
          } else {
            data.cell.styles.textColor = [161, 161, 170]; // Zinc 400
          }
        }
      },
    });
  }

  // -------------------------------------------------------------
  // 10. RUNNING HEADER & "PAGE X OF Y" FOOTERS (TWO-PASS)
  // -------------------------------------------------------------
  const totalPages = doc.getNumberOfPages();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Running Header (Pages 2+)
    if (i > 1) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(161, 161, 170);
      doc.text("QuizX Academic Performance Report", marginLeft, 10);
      doc.text(quizTitleText, pageWidth - marginRight, 10, { align: "right" });

      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.2);
      doc.line(marginLeft, 12, pageWidth - marginRight, 12);
    }

    // Running Footer (All pages)
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.2);
    doc.line(marginLeft, pageHeight - 12, pageWidth - marginRight, pageHeight - 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text("Generated by QuizX Assessment Platform  •  Confidential Academic Record", marginLeft, pageHeight - 7);

    doc.setFont("helvetica", "bold");
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginRight, pageHeight - 7, { align: "right" });
  }

  // 11. Download the generated PDF
  const sanitizedTitle = sanitizeFileName(quiz?.title || "Quiz-Report");
  const fileName = `${sanitizedTitle}-Results-Report.pdf`;
  doc.save(fileName);
}
