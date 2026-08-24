import React, { useState, useEffect } from 'react';
import { FacultyLayout } from '../../components/layout/FacultyLayout';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { api } from '../../services/api';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Check, ExternalLink, Download } from 'lucide-react';

export const QuizShare = () => {
  const pathParts = window.location.pathname.split('/');
  const quizId = pathParts[pathParts.length - 1];

  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [passcodeCopied, setPasscodeCopied] = useState(false);

  useEffect(() => {
    async function loadQuiz() {
      try {
        const res = await api.quizzes.getById(quizId);
        if (res.success && res.quiz) {
          setQuiz(res.quiz);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadQuiz();
  }, [quizId]);

  if (loading) {
    return (
      <FacultyLayout title="Share Quiz">
        <Skeleton className="h-96 w-full max-w-2xl mx-auto" />
      </FacultyLayout>
    );
  }

  const shareUrl = `${window.location.origin}/quiz/${quiz?.quiz_code}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyPasscode = () => {
    if (quiz?.quiz_code) {
      navigator.clipboard.writeText(quiz.quiz_code);
      setPasscodeCopied(true);
      setTimeout(() => setPasscodeCopied(false), 2000);
    }
  };

  const handleDownloadQR = () => {
    const qrCanvas = document.getElementById('quiz-qr-code');
    if (!qrCanvas) return;

    // Create a new offscreen canvas for the styled download image
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    // Set dimensions for a nice shareable card
    canvas.width = 800;
    canvas.height = 1000;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Border accents
    ctx.fillStyle = '#18181b'; // zinc-900
    ctx.fillRect(0, 0, canvas.width, 24);
    ctx.fillRect(0, canvas.height - 24, canvas.width, 24);

    // Logo / Brand Name
    ctx.fillStyle = '#18181b';
    ctx.font = '900 72px "Doto", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QuizX', canvas.width / 2, 140);

    // Instructions
    ctx.font = '800 32px "Doto", sans-serif';
    ctx.fillStyle = '#18181b';
    ctx.fillText('Scan to join the Quiz', canvas.width / 2, 280);

    // Draw the QR Code
    const qrSize = 450;
    const qrX = (canvas.width - qrSize) / 2;
    const qrY = 340;
    
    // Draw white background for QR
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX, qrY, qrSize, qrSize);
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // URL
    ctx.font = '700 24px monospace';
    ctx.fillStyle = '#3f3f46';
    ctx.fillText(shareUrl, canvas.width / 2, 870);
    
    // Passcode
    ctx.font = '800 28px monospace';
    ctx.fillStyle = '#18181b';
    ctx.fillText(`Passcode: ${quiz?.quiz_code}`, canvas.width / 2, 930);

    // Download
    const pngUrl = canvas.toDataURL('image/png').replace('image/png', 'image/octet-stream');
    let downloadLink = document.createElement('a');
    downloadLink.href = pngUrl;
    downloadLink.download = `quiz-qr-${quiz?.quiz_code}.png`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  return (
    <FacultyLayout title="Share Quiz with Students" activePath="/dashboard/quizzes">
      <div className="max-w-2xl mx-auto py-4 sm:py-6">
        <Card className="p-6 sm:p-8 shadow-xs border-zinc-200 text-center space-y-6">
          <div>
            <Badge variant="live" className="mb-2">QUIZ IS LIVE & PUBLISHED</Badge>
            <h2 className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">{quiz?.title}</h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">Share the link or passcode below with your participants</p>
          </div>

          {/* High Contrast Black Quiz Passcode Box */}
          <div className="p-4 sm:p-5 rounded-xl bg-zinc-900 text-white shadow-xs">
            <span className="text-[10px] uppercase font-mono font-bold tracking-widest text-zinc-400 block mb-1">
              Official Quiz Passcode
            </span>
            <div className="text-3xl sm:text-4xl font-mono font-extrabold text-white tracking-widest my-1 select-all flex items-center justify-center gap-2">
              {quiz?.quiz_code}
              <button 
                onClick={handleCopyPasscode}
                className="text-zinc-500 hover:text-white transition-colors p-1"
                title="Copy Passcode"
              >
                {passcodeCopied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
            <p className="text-xs text-zinc-400 mt-1">Students enter this code on the homepage to start</p>
          </div>

          {/* Shareable Link Box */}
          <div className="p-3.5 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-3 text-left">
            <div className="truncate font-mono text-xs sm:text-sm text-zinc-800 font-medium">
              {shareUrl}
            </div>
            <Button variant="primary" size="sm" icon={copied ? Check : Copy} onClick={handleCopy} className="shrink-0">
              {copied ? 'Copied Link!' : 'Copy Link'}
            </Button>
          </div>

          {/* QR Code */}
          <div className="pt-4 border-t border-zinc-100 flex flex-col items-center">
            <span className="text-xs font-mono font-bold text-zinc-600 mb-3">Scan QR Code to Join Instantly</span>
            <div className="p-4 bg-white rounded-xl shadow-xs border border-zinc-300">
              <QRCodeCanvas id="quiz-qr-code" value={shareUrl} size={180} />
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-zinc-100">
            <Button variant="secondary" icon={Download} onClick={handleDownloadQR} className="w-full">
              Download QR
            </Button>
            <Button variant="outline" icon={ExternalLink} onClick={() => window.open(`/quiz/${quiz?.quiz_code}`, '_blank')} className="w-full">
              Open Quiz Page
            </Button>
          </div>

          <div className="pt-4 flex justify-center items-center text-xs border-t border-zinc-100">
            <a href="/dashboard/quizzes" className="text-zinc-600 hover:text-zinc-900 font-bold">
              ← Return to My Quizzes
            </a>
          </div>
        </Card>
      </div>
    </FacultyLayout>
  );
};
