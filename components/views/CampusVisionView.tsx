'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { useStore } from '@/lib/store';
import { ASU_BUILDINGS, decodeAsuClassroom } from '@/lib/asu-campus';
import {
  CampusIncident,
  IncidentCategory,
  IncidentPriority,
} from '@/types/campusx';
import {
  Camera,
  Upload,
  Sparkles,
  MapPin,
  Clock,
  Loader2,
  CheckCircle,
  X,
  Video,
  Aperture,
  ShieldAlert,
} from 'lucide-react';
import { checkTextModeration } from '@/lib/security/content-moderation';

const CATEGORIES: IncidentCategory[] = [
  'Maintenance',
  'Electrical',
  'Cleaning',
  'IT Support',
  'Facilities',
  'Safety',
  'Other',
];

const PRIORITIES: IncidentPriority[] = ['Low', 'Medium', 'High', 'Critical'];

export default function CampusVisionView() {
  const {
    campusIncidents,
    submitCampusIncident,
    student,
    showToast,
    pushNotification,
  } = useStore();

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  const [activeTab, setActiveTab] = useState<'report' | 'my-reports'>('report');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [inappropriateWarning, setInappropriateWarning] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncidentCategory>('Maintenance');
  const [priority, setPriority] = useState<IncidentPriority>('Medium');
  const [building, setBuilding] = useState(`Bldg ${ASU_BUILDINGS[0].code} — ${ASU_BUILDINGS[0].nameEn}`);
  const [floor, setFloor] = useState('1st Floor');
  const [room, setRoom] = useState('');
  const [aiClassification, setAiClassification] = useState<CampusIncident['aiClassification']>();

  const decodedRoom = decodeAsuClassroom(room);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const startLiveCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showToast('Camera API unsupported; please upload a photo.');
      uploadInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      showToast('Could not open live camera; choose a photo from device.');
      uploadInputRef.current?.click();
    }
  };

  const compressImageForVision = async (
    rawDataUrl: string,
    fallbackMime: string
  ): Promise<{ dataUrl: string; mimeType: string }> => {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = rawDataUrl;
      });
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const targetW = Math.max(1, Math.round((img.naturalWidth || 1024) * scale));
      const targetH = Math.max(1, Math.round((img.naturalHeight || 768) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { dataUrl: rawDataUrl, mimeType: fallbackMime || 'image/jpeg' };
      ctx.drawImage(img, 0, 0, targetW, targetH);
      return { dataUrl: canvas.toDataURL('image/jpeg', 0.82), mimeType: 'image/jpeg' };
    } catch {
      return { dataUrl: rawDataUrl, mimeType: fallbackMime || 'image/jpeg' };
    }
  };

  const captureFromCamera = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const srcW = video.videoWidth || 1280;
    const srcH = video.videoHeight || 720;
    const scale = Math.min(1, 1024 / Math.max(srcW, srcH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    stopCamera();
    setImagePreviewUrl(dataUrl);
    await analyzePhotoWithAi(dataUrl, 'image/jpeg');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onloadend = async () => {
      const rawDataUrl = reader.result as string;
      const compressed = await compressImageForVision(rawDataUrl, file.type);
      setImagePreviewUrl(compressed.dataUrl);
      await analyzePhotoWithAi(compressed.dataUrl, compressed.mimeType);
    };
    reader.readAsDataURL(file);
  };

  const analyzePhotoWithAi = async (base64Data: string, mimeType: string) => {
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20_000);

    setIsAnalyzingImage(true);
    setAnalysisError(null);
    setInappropriateWarning(null);
    setAiClassification(undefined);

    try {
      const res = await fetch('/api/campus-vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64Data,
          mimeType,
          userPrompt: 'Diagnose this campus facility or classroom issue and read any visible room code.',
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => null);
      if (data?.inappropriateContent) {
        const warnText = `${data.errorAr || ''} ${data.error || ''}`.trim();
        setImagePreviewUrl(null);
        setAiClassification(undefined);
        setInappropriateWarning(warnText);
        pushNotification({
          title: 'تنبيه محتوى غير لائق / Inappropriate Image Warning',
          message:
            data.errorAr ||
            data.error ||
            'The uploaded image contains inappropriate content and was blocked.',
          category: 'campus',
          targetView: 'campus-vision',
          severity: 'error',
        });
        return;
      }

      if (!res.ok || !data || data.error) {
        const msg =
          data?.error || 'Could not analyze the image right now. You can enter the details manually.';
        setAnalysisError(msg);
        showToast(msg, 'warning');
        return;
      }

      if (data.detectedObject) setTitle(data.detectedObject);
      if (data.reasoning) setDescription(data.reasoning);
      if (data.category && CATEGORIES.includes(data.category)) setCategory(data.category);
      if (data.priority && PRIORITIES.includes(data.priority)) setPriority(data.priority);
      if (typeof data.detectedRoom === 'string' && data.detectedRoom.trim() && !room.trim()) {
        setRoom(data.detectedRoom.trim());
      }
      setAiClassification({
        detectedObject: data.detectedObject || 'Facility Issue',
        confidence: data.confidence || 0.9,
        recommendedDepartment: data.recommendedDepartment || 'University Maintenance',
        reasoning: data.reasoning || '',
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' && !timedOut) return;
      const msg = timedOut
        ? 'Image analysis took too long. You can fill in the form manually and submit.'
        : 'Could not reach the analysis service. You can still fill in the details manually.';
      setAnalysisError(msg);
      showToast(msg);
    } finally {
      clearTimeout(timeoutId);
      if (analyzeAbortRef.current === controller) {
        setIsAnalyzingImage(false);
      }
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isAnalyzingImage) return;

    if (!title.trim() || !description.trim()) {
      showToast('Please enter issue title and description.', 'warning');
      return;
    }

    const textCheck = checkTextModeration(`${title} ${description}`, { preserveDistress: false });
    if (textCheck.flagged) {
      const warn = `${textCheck.warningAr} ${textCheck.warningEn}`;
      setInappropriateWarning(warn);
      pushNotification({
        title: 'تنبيه محتوى غير لائق / Inappropriate Content Warning',
        message: textCheck.warningAr,
        category: 'campus',
        targetView: 'campus-vision',
        severity: 'error',
      });
      return;
    }

    const resolvedBuilding = decodedRoom.isValid
      ? `Bldg ${decodedRoom.buildingCode} — ${decodedRoom.buildingNameEn}`
      : building;
    const resolvedFloor = decodedRoom.isValid ? decodedRoom.floorLabelEn : floor;

    setIsSubmitting(true);
    try {
      await submitCampusIncident({
        studentId: student.studentId,
        studentName: student.fullName,
        isConfidential: false,
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        building: resolvedBuilding,
        floor: resolvedFloor,
        room: room.trim() || 'Not specified',
        imageUrl: imagePreviewUrl || undefined,
        assignedDepartment: aiClassification?.recommendedDepartment || 'Campus Facilities & Maintenance',
        aiClassification,
      });

      setTitle('');
      setDescription('');
      setRoom('');
      setImagePreviewUrl(null);
      setAiClassification(undefined);
      setActiveTab('my-reports');
    } finally {
      setIsSubmitting(false);
    }
  };

  const myReports = campusIncidents.filter((inc) => inc.studentId === student.studentId);

  return (
    <div className="space-y-6 pb-8 animate-in fade-in duration-200">
      {/* Clean Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">Report a Problem</h2>
          <p className="text-sm text-[#64748B] mt-0.5">
            Snap or upload a photo with the room number to notify campus facilities.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E9EEF5] shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`px-4 h-9 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              activeTab === 'report'
                ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            New Report
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my-reports')}
            className={`px-4 h-9 rounded-lg text-xs font-medium cursor-pointer transition-colors flex items-center gap-1.5 ${
              activeTab === 'my-reports'
                ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <span>My Reports</span>
            <span className="font-mono text-[11px] text-[#0284C7] font-semibold tabular-nums">
              {myReports.length}
            </span>
          </button>
        </div>
      </header>

      {activeTab === 'report' ? (
        <form onSubmit={handleSubmitReport} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Camera / Upload Section */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Camera className="w-4 h-4" />
                <span>Problem Photo (Camera or Upload)</span>
              </h2>

              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />

              {isCameraOpen ? (
                <div className="space-y-3">
                  <div className="relative rounded-xl overflow-hidden bg-[#1A2433] aspect-video border border-[#DCE4EF]">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={captureFromCamera}
                      className="flex-1 h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Aperture className="w-4 h-4" />
                      <span>Capture Snapshot</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="h-11 px-4 rounded-xl bg-[#F7F9FC] hover:bg-[#E6EEF8] border border-[#DCE4EF] text-[#475569] text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : imagePreviewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[#E2E8F0] aspect-video bg-[#F7F9FC]">
                  <Image
                    src={imagePreviewUrl}
                    alt="Problem Photo"
                    fill
                    className="object-cover"
                    referrerPolicy="no-referrer"
                  />
                  {isAnalyzingImage && (
                    <div className="absolute inset-0 bg-[#0284C7]/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white z-10">
                      <Loader2 className="w-7 h-7 animate-spin" />
                      <span className="text-xs font-semibold">Analyzing image...</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      analyzeAbortRef.current?.abort();
                      setIsAnalyzingImage(false);
                      setAnalysisError(null);
                      setImagePreviewUrl(null);
                      setAiClassification(undefined);
                    }}
                    className="absolute top-2 right-2 z-20 p-1.5 rounded-lg bg-white/95 text-[#BE123C] border border-[#FECDD3] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={startLiveCamera}
                    className="p-5 rounded-xl border-2 border-dashed border-[#DCE4EF] hover:border-[#0284C7] bg-[#F7F9FC] hover:bg-[#EEF3F9] flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                  >
                    <Video className="w-7 h-7 text-[#0F172A]" />
                    <span className="text-xs font-bold text-[#0F172A]">Open Camera</span>
                    <span className="text-[10px] text-[#64748B]">Live Capture</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="p-5 rounded-xl border-2 border-dashed border-[#DCE4EF] hover:border-[#0284C7] bg-[#F7F9FC] hover:bg-[#EEF3F9] flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                  >
                    <Upload className="w-7 h-7 text-[#0F172A]" />
                    <span className="text-xs font-bold text-[#0F172A]">Upload Image</span>
                    <span className="text-[10px] text-[#64748B]">From Gallery</span>
                  </button>
                </div>
              )}

              {inappropriateWarning && !isAnalyzingImage && (
                <div className="p-4 rounded-xl bg-[#FFF1F2] border-2 border-[#FECDD3] text-[#9F1239] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <ShieldAlert className="w-4 h-4 shrink-0 text-[#BE123C]" />
                    <span>Warning: Inappropriate Content Blocked · تنبيه محتوى غير لائق</span>
                  </div>
                  <p className="text-xs leading-relaxed">{inappropriateWarning}</p>
                </div>
              )}

              {analysisError && !isAnalyzingImage && (
                <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C]">
                  {analysisError}
                </div>
              )}

              {aiClassification && (
                <div className="p-3.5 rounded-xl bg-[#EEF3F9] border border-[#E2E8F0] text-xs space-y-1">
                  <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Detected Issue</span>
                  </div>
                  <div className="text-[#0F172A] font-semibold">{aiClassification.detectedObject}</div>
                </div>
              )}
            </div>

            <div className="bg-[#F7F9FC] border border-[#E2E8F0] rounded-2xl p-4 text-xs text-[#475569] space-y-1">
              <div className="text-[11px] font-bold text-[#0F172A] uppercase tracking-wider">
                Reporter Identity
              </div>
              <div className="font-semibold text-[#0F172A]">
                {student.fullName} · ID <span className="font-mono">{student.universityId}</span>
              </div>
              <p className="text-[11px] text-[#64748B]">
                Reports are logged under your official ASU student profile for faster maintenance follow-up.
              </p>
            </div>
          </div>

          {/* Right: Details Form */}
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
            <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              <span>Problem Details & Location</span>
            </h2>

            <div>
              <label className="font-semibold text-[#0F172A] block mb-1">Problem Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Broken projector or AC malfunction"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="font-semibold text-[#0F172A] block mb-1">Description *</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue clearly..."
                className="w-full p-3 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="font-semibold text-[#0F172A] block mb-1">Room Number</label>
                <input
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="7106 / 1B12"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] font-mono focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="font-semibold text-[#0F172A] block mb-1">Building</label>
                <select
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                >
                  {ASU_BUILDINGS.map((b) => (
                    <option key={b.code} value={`Bldg ${b.code} — ${b.nameEn}`}>
                      {b.code} · {b.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="font-semibold text-[#0F172A] block mb-1">Floor</label>
                <input
                  type="text"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            {decodedRoom.isValid && (
              <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-medium text-[#047857]">
                {decodedRoom.summaryEn}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-[#0F172A] block mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IncidentCategory)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-[#0F172A] block mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as IncidentPriority)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isAnalyzingImage}
              className="w-full h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting Report...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Submit Problem Report</span>
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {myReports.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white border border-[#E2E8F0] text-center space-y-2">
              <Clock className="w-8 h-8 text-[#64748B] mx-auto" />
              <p className="text-xs text-[#64748B]">You have not submitted any reports yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myReports.map((inc) => (
                <div
                  key={inc.incidentId}
                  className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#64748B] font-bold">
                      #{inc.incidentId}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                      {inc.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A]">{inc.title}</h3>
                  <p className="text-[#475569] line-clamp-2 leading-relaxed">{inc.description}</p>
                  <div className="text-[11px] font-semibold text-[#0F172A] pt-1">
                    {inc.building} · {inc.room}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
