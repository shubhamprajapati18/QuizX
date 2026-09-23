// Word export was removed as per user requirement. Only PDF and CSV are supported.
export async function generateQuizReportWord() {
  throw new Error("Word export is disabled. Use PDF or CSV.");
}
