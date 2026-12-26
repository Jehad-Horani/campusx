'use client';

import React, { useState, useEffect } from 'react';
import { useStore } from '@/lib/store';
import { CommunityEvent } from '@/types/campusx';
import {
  Users,
  Calendar,
  MapPin,
  PlusCircle,
  Search,
  Phone,
  Clock,
  X,
  Loader2,
} from 'lucide-react';

export function CommunityHubView() {
  const { student, events, submitEventProposal, t } = useStore();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showProposeModal, setShowProposeModal] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('11:00');
  const [newEndTime, setNewEndTime] = useState('14:00');
  const [newLoc, setNewLoc] = useState('');
  const [newOrganizer, setNewOrganizer] = useState('');
  const [newContactInfo, setNewContactInfo] = useState('');
  const [newCat, setNewCat] = useState<
    'Environment' | 'Health' | 'Education' | 'Charity' | 'Campus Life'
  >('Campus Life');

  useEffect(() => {
    const timer = setTimeout(() => {
      setNewDate(
        (prev) => prev || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const categories = ['All', 'Education', 'Environment', 'Health', 'Charity', 'Campus Life'];

  const approvedEvents = events.filter((e: CommunityEvent) => {
    if (e.status !== 'approved') return false;
    const matchesCategory = selectedCategory === 'All' || e.category === selectedCategory;
    const matchesSearch =
      e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.location.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const myPendingEvents = events.filter(
    (e: CommunityEvent) =>
      e.status === 'pending' && e.submittedByStudentId === student.studentId
  );

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !newTitle.trim() || !newContactInfo.trim()) return;

    setIsSubmitting(true);
    try {
      await submitEventProposal({
        title: newTitle.trim(),
        description: newDesc.trim(),
        eventDate: newDate || new Date().toISOString().split('T')[0],
        startTime: newStartTime,
        endTime: newEndTime,
        location: newLoc.trim() || 'ASU Campus',
        organizer: newOrganizer.trim() || student.fullName,
        contactInfo: newContactInfo.trim(),
        category: newCat,
      });

      setShowProposeModal(false);
      setNewTitle('');
      setNewDesc('');
      setNewLoc('');
      setNewOrganizer('');
      setNewContactInfo('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{t.community.title}</h2>
          <p className="text-sm text-[#64748B] mt-0.5">{t.community.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowProposeModal(true)}
          className="h-10 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors self-start sm:self-auto"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{t.community.proposeEvent}</span>
        </button>
      </header>

      {myPendingEvents.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 space-y-2 text-xs">
          <div className="font-semibold text-[#B45309] flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            <span>Pending Admin Approval</span>
          </div>
          <div className="divide-y divide-[#FDE68A]">
            {myPendingEvents.map((evt) => (
              <div
                key={evt.eventId}
                className="text-[#0F172A] flex items-center justify-between py-2"
              >
                <span className="font-medium">{evt.title}</span>
                <span className="text-xs font-mono text-[#B45309]">{evt.eventDate}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#0F1F38] text-white'
                    : 'bg-[#F4F6F9] text-[#475569] hover:bg-[#E9EEF5]'
                }`}
              >
                {cat === 'All' ? t.community.allCategories : cat}
              </button>
            ))}
          </div>

          <div className="relative sm:w-60">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute top-3 left-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="w-full h-9 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#0284C7] pl-8 pr-3"
            />
          </div>
        </div>

        {approvedEvents.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Users className="w-7 h-7 text-[#94A3B8] mx-auto" />
            <p className="text-sm text-[#64748B]">No published events match your filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F6]">
            {approvedEvents.map((evt) => (
              <article
                key={evt.eventId}
                className="py-5 first:pt-2 last:pb-1 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    <span className="font-medium text-[#0284C7]">{evt.category}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#334155]">
                      <Calendar className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {evt.eventDate} ({evt.startTime} – {evt.endTime})
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#0F172A]">{evt.title}</h3>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {evt.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {evt.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {evt.organizer}
                    </span>
                  </div>
                </div>

                <div className="lg:w-56 shrink-0 text-xs lg:text-end space-y-0.5">
                  <div className="text-[#64748B]">Contact</div>
                  <div className="inline-flex items-center gap-1.5 text-[#0F172A] font-medium break-all">
                    <Phone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span>{evt.contactInfo}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SUBMIT EVENT MODAL */}
      {showProposeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/40 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E5EAF1] p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between pb-3 border-b border-[#EEF2F6]">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">{t.community.proposeEvent}</h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Reviewed by administration before appearing publicly.
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowProposeModal(false)}
                className="p-2 rounded-lg hover:bg-[#F4F6F9] text-[#64748B] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitProposal} className="space-y-3.5 text-xs">
              <div>
                <label className="font-medium text-[#334155] block mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Competitive Programming Workshop"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="font-medium text-[#334155] block mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe the event details..."
                  className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Start</label>
                  <input
                    type="time"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">End</label>
                  <input
                    type="time"
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Location *</label>
                  <input
                    type="text"
                    required
                    value={newLoc}
                    onChange={(e) => setNewLoc(e.target.value)}
                    placeholder="Bldg 10 Auditorium"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Category</label>
                  <select
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value as CommunityEvent['category'])}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  >
                    <option value="Campus Life">Campus Life</option>
                    <option value="Education">Education</option>
                    <option value="Environment">Environment</option>
                    <option value="Health">Health</option>
                    <option value="Charity">Charity</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Organizer</label>
                  <input
                    type="text"
                    value={newOrganizer}
                    onChange={(e) => setNewOrganizer(e.target.value)}
                    placeholder="Club or Student Name"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Contact Info *</label>
                  <input
                    type="text"
                    required
                    value={newContactInfo}
                    onChange={(e) => setNewContactInfo(e.target.value)}
                    placeholder="WhatsApp 079... or Email"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#EEF2F6] flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowProposeModal(false)}
                  className="h-10 px-4 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#475569] font-medium cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit Proposal</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
