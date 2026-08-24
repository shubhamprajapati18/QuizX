import React, { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Select } from '../../components/ui/Select';
import { QuizBuilder } from './QuizBuilder';
import { api } from '../../services/api';
import { Sparkles, Wand2, RefreshCw, CheckSquare, FileText, ArrowRight } from 'lucide-react';

export const QuizAiGenerator = () => {
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [numQuestions, setNumQuestions] = useState(5);
  const [questionTypes, setQuestionTypes] = useState({
    mcq: true,
    true_false: false,
    short_answer: false
  });
  const [sourceMaterial, setSourceMaterial] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [generatedResult, setGeneratedResult] = useState(null);

  const handleTypeToggle = (typeKey) => {
    setQuestionTypes(prev => ({
      ...prev,
      [typeKey]: !prev[typeKey]
    }));
  };

  const handleGenerate = async (e) => {
    e?.preventDefault();
    if (!topic.trim()) {
      setError('Please provide a topic or subject for the quiz.');
      return;
    }

    const selectedTypes = Object.keys(questionTypes).filter(k => questionTypes[k]);
    if (selectedTypes.length === 0) {
      setError('Please select at least one question type (MCQ, True/False, or Short Answer).');
      return;
    }

    setIsGenerating(true);
    setError('');

    // Purge any stale generic draft before mounting new AI session
    localStorage.removeItem('quiz_builder_draft_new');

    try {
      const res = await api.ai.generateQuiz({
        topic: topic.trim(),
        difficulty,
        num_questions: Number(numQuestions) || 5,
        question_types: selectedTypes,
        source_material: sourceMaterial.trim()
      });

      if (res.success && res.quiz) {
        setGeneratedResult(res.quiz);
      } else {
        setError(res.message || 'Failed to generate quiz with AI.');
      }
    } catch (err) {
      setError(err.message || 'AI Generation failed. Please verify API key or try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  if (generatedResult) {
    return (
      <div className="space-y-6">
        <QuizBuilder
          initialQuestions={generatedResult.questions}
          importSessionId={`ai_gen_${Date.now()}`}
          docName={`AI Generated: ${topic.trim()}`}
        />
      </div>
    );
  }

  return (
    <Card className="max-w-3xl mx-auto p-6 sm:p-8 shadow-xs border-zinc-200">
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-xl bg-zinc-900 text-white flex items-center justify-center mx-auto mb-3 font-bold shadow-xs">
          <Sparkles className="w-7 h-7" />
        </div>
        <Badge variant="draft" className="mb-2">GEMINI AI GENERATOR</Badge>
        <h3 className="text-2xl font-extrabold text-zinc-900 tracking-tight">Generate Quiz with Gemini AI</h3>
        <p className="text-xs sm:text-sm text-zinc-600 max-w-lg mx-auto mt-1">
          Specify your subject topic, target difficulty, question types, and optional syllabus material. Gemini will generate a structured, educator-editable quiz instantly.
        </p>
      </div>

      {error && <Alert type="error" className="mb-6">{error}</Alert>}

      <form onSubmit={handleGenerate} className="space-y-6">
        {/* Topic Input */}
        <div>
          <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
            Quiz Topic / Subject *
          </label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Data Structures & Algorithms, Cell Biology, Microeconomics"
            className="w-full rounded-lg border border-zinc-200 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none transition-colors"
            required
          />
        </div>

        {/* Difficulty & Number of Questions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Select
              label="Target Difficulty Level"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              options={[
                { label: 'Easy (Introductory)', value: 'easy' },
                { label: 'Medium (Standard)', value: 'medium' },
                { label: 'Hard (Advanced)', value: 'hard' }
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
              Number of Questions (1 - 50)
            </label>
            <input
              type="number"
              min="1"
              max="50"
              value={numQuestions}
              onChange={(e) => setNumQuestions(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Question Types Selection */}
        <div>
          <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-2">
            Allowed Question Types *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
              questionTypes.mcq ? 'border-zinc-900 bg-zinc-50 font-bold' : 'border-zinc-200 bg-white text-zinc-600'
            }`}>
              <input
                type="checkbox"
                checked={questionTypes.mcq}
                onChange={() => handleTypeToggle('mcq')}
                className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              <span className="text-xs">Multiple Choice (MCQ)</span>
            </label>

            <label className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
              questionTypes.true_false ? 'border-zinc-900 bg-zinc-50 font-bold' : 'border-zinc-200 bg-white text-zinc-600'
            }`}>
              <input
                type="checkbox"
                checked={questionTypes.true_false}
                onChange={() => handleTypeToggle('true_false')}
                className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              <span className="text-xs">True / False</span>
            </label>

            <label className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
              questionTypes.short_answer ? 'border-zinc-900 bg-zinc-50 font-bold' : 'border-zinc-200 bg-white text-zinc-600'
            }`}>
              <input
                type="checkbox"
                checked={questionTypes.short_answer}
                onChange={() => handleTypeToggle('short_answer')}
                className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              <span className="text-xs">Short Answer</span>
            </label>
          </div>
        </div>

        {/* Source Reference Material */}
        <div>
          <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span>Source Reference Material (Optional)</span>
            <span className="text-[10px] text-zinc-400 font-normal">Paste notes, syllabus text, or lecture outline</span>
          </label>
          <textarea
            rows="4"
            value={sourceMaterial}
            onChange={(e) => setSourceMaterial(e.target.value)}
            placeholder="Paste source text or lecture notes here for Gemini to base questions on..."
            className="w-full rounded-lg border border-zinc-200 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none transition-colors"
          />
        </div>

        {/* Submit Button */}
        <Button
          type="submit"
          disabled={isGenerating || !topic.trim()}
          variant="primary"
          icon={isGenerating ? RefreshCw : Wand2}
          className="w-full py-3 text-sm font-bold shadow-xs"
        >
          {isGenerating ? (
            <span className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              Generating Quiz Questions with Gemini AI...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Generate Quiz Draft with AI
            </span>
          )}
        </Button>
      </form>
    </Card>
  );
};
