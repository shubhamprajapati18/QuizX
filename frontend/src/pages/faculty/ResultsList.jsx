import React, { useState, useEffect, useMemo } from "react";
import { FacultyLayout } from "../../components/layout/FacultyLayout";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import { api } from "../../services/api";
import {
  Search,
  Download,
  Eye,
  Users,
  Filter,
  ArrowUpDown,
  Clock,
  Trophy,
  AlertCircle,
  GraduationCap
} from "lucide-react";
import { DownloadReportDropdown } from "../../components/common/DownloadReportDropdown";
import { generateQuizReportPdf } from "../../utils/reportPdfGenerator";

const SORT_OPTIONS = [
  { value: "latest", label: "Latest First", icon: Clock },
  { value: "oldest", label: "Oldest First", icon: Clock },
  { value: "rank", label: "Rank Wise (Score)", icon: Trophy },
];

const DEPARTMENT_FILTER_OPTIONS = [
  { value: "all", label: "All Departments" },
  { value: "CSE", label: "CSE — Computer Science Engineering" },
  { value: "AIML", label: "AIML — AI & Machine Learning" },
  { value: "DS", label: "DS — Data Science" },
  { value: "IT", label: "IT — Information Technology" },
  { value: "CS", label: "CS — Computer Science" },
  { value: "ME", label: "ME — Mechanical Engineering" },
  { value: "CIVIL", label: "CIVIL — Civil Engineering" },
  { value: "ECE", label: "ECE — Electronics & Comm Engg" }
];



export const ResultsList = () => {
  const urlParams = new URLSearchParams(window.location.search);
  const initialQuizId = urlParams.get("quizId") || "";

  const [results, setResults] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [selectedQuizId, setSelectedQuizId] = useState(initialQuizId);
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortMode, setSortMode] = useState("latest");
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState(null);

  // Initial load: Fetch quiz list and default to latest created quiz
  useEffect(() => {
    async function initialize() {
      setLoading(true);
      try {
        const res = await api.results.getAll({ quizId: "all" });
        if (res.success) {
          const fetchedQuizzes = res.quizzes || [];
          setQuizzes(fetchedQuizzes);

          // If no specific quizId in URL, default to the latest created quiz
          let targetQuizId = initialQuizId;
          if (!targetQuizId && fetchedQuizzes.length > 0) {
            targetQuizId = fetchedQuizzes[0].id;
          }
          setSelectedQuizId(targetQuizId || "all");

          // Load results for default quiz
          const resultsRes = await api.results.getAll({
            quizId: targetQuizId || "all",
            department: "all",
            search: "",
          });
          if (resultsRes.success) {
            setResults(resultsRes.results || []);
          }
        }
      } catch (err) {
        console.error("Failed to load initial results:", err);
      } finally {
        setLoading(false);
        setInitialized(true);
      }
    }
    initialize();
  }, []);

  // Fetch results when filters change (after initialization)
  useEffect(() => {
    if (!initialized) return;

    async function loadResults() {
      setLoading(true);
      try {
        const res = await api.results.getAll({
          quizId: selectedQuizId || "all",
          department: departmentFilter,
          search: "",
        });
        if (res.success) {
          setResults(res.results || []);
          if (res.quizzes && res.quizzes.length > 0 && quizzes.length === 0) {
            setQuizzes(res.quizzes);
          }
        }
      } catch (err) {
        console.error("Error fetching results:", err);
      } finally {
        setLoading(false);
      }
    }
    loadResults();
  }, [selectedQuizId, departmentFilter, initialized]);

  // Build quiz options for Shadcn Select: Newest first, with "All Quizzes" at the end
  const quizSelectOptions = useMemo(() => {
    const options = quizzes.map((q) => ({
      value: q.id,
      label: q.title,
    }));
    if (options.length > 0) {
      options.push({ separator: true, value: "__separator__" });
    }
    options.push({ value: "all", label: "All Quizzes" });
    return options;
  }, [quizzes]);

  // Split results into attempted vs. unattempted, sort only attempted, and append unattempted at the end
  const sortedResults = useMemo(() => {
    const attempted = [];
    const notAttempted = [];

    const searchLower = searchTerm.toLowerCase();

    results.forEach((item) => {
      if (searchLower) {
        const matches = 
          (item.participant_name || "").toLowerCase().includes(searchLower) ||
          (item.roll_number || "").toLowerCase().includes(searchLower) ||
          (item.participant_email || "").toLowerCase().includes(searchLower) ||
          (item.department || "").toLowerCase().includes(searchLower) ||
          (item.year || "").toLowerCase().includes(searchLower) ||
          (item.college || "").toLowerCase().includes(searchLower);
        
        if (!matches) return;
      }

      if (item.is_attempted) {
        attempted.push(item);
      } else {
        notAttempted.push(item);
      }
    });

    // Apply selected sorting ONLY to attempted submissions
    if (sortMode === "oldest") {
      attempted.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else if (sortMode === "rank") {
      attempted.sort(
        (a, b) => Number(b.percentage || 0) - Number(a.percentage || 0)
      );
    } else {
      // Default: 'latest'
      attempted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    // Always sort unattempted by latest internally and place at the very end
    notAttempted.sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    // Incomplete / not attempted submissions are always placed at the end of the results
    return [...attempted, ...notAttempted];
  }, [results, sortMode, searchTerm]);

  const handleExportCSV = () => {
    if (sortedResults.length === 0) return;
    const headers = [
      "Student Name",
      "Roll Number",
      "Email",
      "Department",
      "Year",
      "College",
      "Quiz Title",
      "Score",
      "Max Score",
      "Percentage",
      "Status",
      "Attempted",
      "Submitted Date",
    ];
    const rows = sortedResults.map((r) => [
      `"${r.participant_name || ""}"`,
      `"${r.roll_number || "N/A"}"`,
      `"${r.participant_email || "N/A"}"`,
      `"${r.department || "N/A"}"`,
      `"${r.year || "N/A"}"`,
      `"${r.college || "N/A"}"`,
      `"${r.quiz_title || ""}"`,
      r.is_attempted ? r.total_score : 0,
      r.max_score || 0,
      r.is_attempted ? `${r.percentage}%` : "0%",
      r.display_status || (r.is_attempted ? r.status : "NOT ATTEMPTED"),
      r.is_attempted ? "Yes" : "No",
      `"${new Date(r.created_at).toLocaleString()}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `QuizX_Results_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPdf = async () => {
    if (sortedResults.length === 0) return;
    setDownloadingFormat("pdf");
    try {
      const activeQuiz =
        quizzes.find((q) => q.id === selectedQuizId) ||
        (selectedQuizId === "all" ? { title: "All Quizzes Assessment", quiz_code: "ALL" } : quizzes[0]) || {
          title: sortedResults[0]?.quiz_title || "Quiz Performance Report",
          quiz_code: sortedResults[0]?.quiz_code || "QZ",
          total_marks: sortedResults[0]?.max_score || 100,
        };

      let analytics = null;
      const targetQuizId =
        selectedQuizId && selectedQuizId !== "all" ? selectedQuizId : quizzes[0]?.id;
      if (targetQuizId) {
        try {
          const aRes = await api.results.getAnalytics(targetQuizId);
          if (aRes.success && aRes.analytics) analytics = aRes.analytics;
        } catch (err) {
          console.warn("Could not fetch analytics for PDF report:", err);
        }
      }

      let facultyUser = null;
      try {
        const pRes = await api.auth.getProfile();
        if (pRes.success && pRes.faculty) facultyUser = pRes.faculty;
      } catch {}

      await generateQuizReportPdf({
        quiz: activeQuiz,
        results: sortedResults,
        analytics,
        facultyUser,
      });
    } catch (err) {
      console.error("PDF generation error:", err);
      alert("Failed to generate PDF report: " + (err.message || "Unknown error"));
    } finally {
      setDownloadingFormat(null);
    }
  };


  const totalSubmissions = sortedResults.length;
  const attemptedSubmissions = sortedResults.filter((r) => r.is_attempted);
  const avgPercentage =
    attemptedSubmissions.length > 0
      ? Math.round(
          attemptedSubmissions.reduce(
            (acc, r) => acc + Number(r.percentage || 0),
            0
          ) / attemptedSubmissions.length
        )
      : 0;

  return (
    <FacultyLayout
      title="Student Results Workspace"
      activePath="/dashboard/results"
    >
      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Card className="p-4 sm:p-5 border-zinc-200">
          <span className="text-[11px] font-mono font-bold uppercase text-zinc-500">
            Total Submissions
          </span>
          <div className="text-2xl font-extrabold text-zinc-900 font-mono mt-1 flex items-baseline gap-2">
            {totalSubmissions}
            {totalSubmissions > attemptedSubmissions.length && (
              <span className="text-xs font-normal text-zinc-400 font-sans">
                ({attemptedSubmissions.length} attempted)
              </span>
            )}
          </div>
        </Card>
        <Card className="p-4 sm:p-5 border-zinc-200">
          <span className="text-[11px] font-mono font-bold uppercase text-zinc-500">
            Class Average Score
          </span>
          <div className="text-2xl font-extrabold text-zinc-900 font-mono mt-1">
            {avgPercentage}%
          </div>
        </Card>
        <Card className="p-4 sm:p-5 border-zinc-200">
          <span className="text-[11px] font-mono font-bold uppercase text-zinc-500">
            Passing Attempts (≥50%)
          </span>
          <div className="text-2xl font-extrabold text-zinc-900 font-mono mt-1">
            {
              attemptedSubmissions.filter(
                (r) => Number(r.percentage || 0) >= 50
              ).length
            }
          </div>
        </Card>
      </div>

      {/* Filter Controls Bar */}
      <Card className="p-4 mb-6 border-zinc-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left: Quiz Dropdown + Sort Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-zinc-400" />
              <span className="text-xs font-mono font-bold text-zinc-700">
                Quiz:
              </span>
              <Select
                value={selectedQuizId || "all"}
                onValueChange={(val) => setSelectedQuizId(val)}
                options={quizSelectOptions}
                placeholder="Select quiz..."
              />
            </div>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-zinc-400" />
              <span className="text-xs font-mono font-bold text-zinc-700">
                Sort:
              </span>
              <Select
                value={sortMode}
                onValueChange={(val) => setSortMode(val)}
                options={SORT_OPTIONS}
                placeholder="Sort by..."
              />
            </div>

            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-zinc-400" />
              <span className="text-xs font-mono font-bold text-zinc-700">
                Dept:
              </span>
              <Select
                value={departmentFilter}
                onValueChange={(val) => setDepartmentFilter(val)}
                options={DEPARTMENT_FILTER_OPTIONS}
                placeholder="Filter department..."
              />
            </div>
          </div>

          {/* Right: Real-time Search Input + Export CSV */}
          <div className="flex items-center gap-3">
            <div className="w-full sm:w-80">
              <Input
                placeholder="Search name, roll no, email, dept, year, college..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                icon={Search}
              />
            </div>
            <DownloadReportDropdown
              onDownloadPdf={handleDownloadPdf}
              onExportCsv={handleExportCSV}
              disabled={sortedResults.length === 0}
              loadingFormat={downloadingFormat}
              buttonText="Download Results"
            />
          </div>
        </div>
      </Card>

      {/* Results DataTable */}
      <Card className="overflow-hidden border-zinc-200">
        {loading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : sortedResults.length === 0 ? (
          <div className="p-12 text-center text-zinc-500">
            <Users className="w-10 h-10 text-zinc-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-zinc-800 uppercase">
              No Submissions Found
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              No student submissions match your filter criteria yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm text-zinc-700 whitespace-nowrap">
              <thead className="bg-zinc-100 text-[11px] font-mono uppercase font-bold text-zinc-600 border-b border-zinc-200">
                <tr>
                  {sortMode === "rank" && (
                    <th className="p-3.5 w-12 text-center">Rank</th>
                  )}
                  <th className="p-3.5">Student Name</th>
                  <th className="p-3.5">Roll Number</th>
                  <th className="p-3.5">Department</th>
                  <th className="p-3.5">Quiz Title</th>
                  <th className="p-3.5">Score</th>
                  <th className="p-3.5">Percentage</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Submitted Date</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {sortedResults.map((res, index) => {
                  const isPass =
                    res.is_attempted && Number(res.percentage || 0) >= 50;
                  const isAttempted = res.is_attempted !== false;

                  return (
                    <tr
                      key={res.id}
                      className={`transition-colors ${
                        !isAttempted
                          ? "bg-zinc-50/50 hover:bg-zinc-100/60 opacity-80"
                          : "hover:bg-zinc-50/80"
                      }`}
                    >
                      {sortMode === "rank" && (
                        <td className="p-3.5 text-center">
                          {isAttempted ? (
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-mono font-bold ${
                                index === 0
                                  ? "bg-zinc-900 text-white"
                                  : index === 1
                                  ? "bg-zinc-200 text-zinc-800"
                                  : index === 2
                                  ? "bg-zinc-100 text-zinc-700 border border-zinc-300"
                                  : "text-zinc-500 font-medium"
                              }`}
                            >
                              {index + 1}
                            </span>
                          ) : (
                            <span className="text-zinc-400 font-mono text-xs">
                              —
                            </span>
                          )}
                        </td>
                      )}
                      <td className="p-3.5 font-bold text-zinc-900">
                        <div className="flex items-center gap-1.5">
                          <span>{res.participant_name}</span>
                          {!isAttempted && (
                            <span
                              title="Student left or submitted without attempting any questions"
                              className="text-zinc-400"
                            >
                              <AlertCircle className="w-3.5 h-3.5 inline text-amber-500/70" />
                            </span>
                          )}
                        </div>
                        {res.participant_email && (
                          <div className="text-[11px] font-normal text-zinc-400 font-sans">
                            {res.participant_email}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-xs text-zinc-600">
                        {res.roll_number || "N/A"}
                      </td>
                      <td className="p-3.5 text-xs text-zinc-600">
                        {res.department ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-zinc-100 text-zinc-900 border border-zinc-200">
                            {res.department}
                          </span>
                        ) : (
                          "N/A"
                        )}
                        {res.year && (
                          <span className="text-zinc-400 ml-1.5 text-[11px] font-mono">
                            ({res.year})
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-medium text-zinc-800 max-w-xs truncate">
                        {res.quiz_title}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-zinc-900">
                        {isAttempted ? (
                          `${res.total_score} / ${res.max_score}`
                        ) : (
                          <span className="text-zinc-400 font-normal">
                            0 / {res.max_score}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5">
                        {isAttempted ? (
                          <span
                            className={`font-mono font-bold px-2 py-0.5 rounded text-xs ${
                              isPass
                                ? "bg-zinc-900 text-white"
                                : "bg-zinc-100 text-zinc-800 border border-zinc-300"
                            }`}
                          >
                            {res.percentage}%
                          </span>
                        ) : (
                          <span className="font-mono text-zinc-400 px-2 py-0.5 text-xs">
                            0%
                          </span>
                        )}
                      </td>
                      <td className="p-3.5">
                        {isAttempted ? (
                          <Badge
                            variant={
                              res.status === "submitted" ? "live" : "draft"
                            }
                            size="sm"
                          >
                            {res.status.toUpperCase()}
                          </Badge>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200/80">
                            NOT ATTEMPTED
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-xs font-mono text-zinc-500">
                        {new Date(res.created_at).toLocaleDateString()}{" "}
                        {new Date(res.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="p-3.5 text-right">
                        <a href={`/dashboard/submission/${res.id}`}>
                          <Button variant="ghost" size="sm" icon={Eye}>
                            Inspect
                          </Button>
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </FacultyLayout>
  );
};
