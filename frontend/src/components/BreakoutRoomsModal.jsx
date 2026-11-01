import React, { useState } from 'react';
import {
  Users,
  Grid,
  Plus,
  Trash2,
  Play,
  StopCircle,
  Megaphone,
  X,
  Clock,
  Shuffle,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

export const BreakoutRoomsModal = ({
  isOpen,
  onClose,
  isHost = false,
  breakoutRooms = [],
  breakoutAssignments = {},
  remoteParticipants = new Map(),
  activeBreakoutId = null,
  activeBreakoutName = '',
  breakoutOpenStatus = false,
  onCreateRooms,
  onAssignParticipants,
  onOpenAll,
  onCloseAll,
  onJoinRoom,
  onLeaveRoom,
  onBroadcastAnnouncement,
}) => {
  const [roomCount, setRoomCount] = useState(2);
  const [rooms, setRooms] = useState(() => [
    { id: 'room-1', name: 'Breakout Room 1' },
    { id: 'room-2', name: 'Breakout Room 2' },
  ]);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [assignments, setAssignments] = useState({});
  const [announcementText, setAnnouncementText] = useState('');
  const [broadcastSent, setBroadcastSent] = useState(false);

  if (!isOpen) return null;

  const participantsList = Array.from(remoteParticipants.values());

  const handleAddRoom = () => {
    const nextId = `room-${rooms.length + 1}`;
    const nextName = `Breakout Room ${rooms.length + 1}`;
    setRooms([...rooms, { id: nextId, name: nextName }]);
  };

  const handleRemoveRoom = (id) => {
    if (rooms.length <= 1) return;
    setRooms(rooms.filter((r) => r.id !== id));
  };

  const handleRoomNameChange = (id, newName) => {
    setRooms(rooms.map((r) => (r.id === id ? { ...r, name: newName } : r)));
  };

  const handleAutoDistribute = () => {
    if (rooms.length === 0 || participantsList.length === 0) return;
    const newAssignments = {};
    participantsList.forEach((p, index) => {
      const roomIndex = index % rooms.length;
      newAssignments[p.socketId] = rooms[roomIndex].id;
    });
    setAssignments(newAssignments);
    onAssignParticipants?.(newAssignments);
  };

  const handleParticipantAssign = (socketId, targetRoomId) => {
    const updated = { ...assignments, [socketId]: targetRoomId };
    setAssignments(updated);
    onAssignParticipants?.(updated);
  };

  const handleCreateAndOpen = () => {
    onCreateRooms?.(rooms);
    onOpenAll?.(durationMinutes);
    onClose?.();
  };

  const handleSendAnnouncement = (e) => {
    e.preventDefault();
    if (!announcementText.trim()) return;
    onBroadcastAnnouncement?.(announcementText.trim());
    setAnnouncementText('');
    setBroadcastSent(true);
    setTimeout(() => setBroadcastSent(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <div
        className="w-full max-w-xl bg-[#202124] border border-white/10 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-5 text-white max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
              <Grid className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Breakout Rooms</h3>
              <p className="text-xs text-slate-400">
                {isHost ? 'Split participants into smaller group discussions' : 'Join smaller discussion groups'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Active Status Banner if rooms are currently open */}
          {breakoutOpenStatus && (
            <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-semibold">Breakout rooms are currently active</span>
              </div>
              {isHost && (
                <button
                  type="button"
                  onClick={onCloseAll}
                  className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1 shadow-sm"
                >
                  <StopCircle className="w-3.5 h-3.5" />
                  <span>End All Rooms</span>
                </button>
              )}
            </div>
          )}

          {/* Participant View (Attendee) */}
          {!isHost ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                {breakoutOpenStatus
                  ? 'Select your assigned breakout room below to join the group:'
                  : 'Breakout rooms are not currently active. The host will open them shortly.'}
              </p>

              {breakoutRooms.map((room) => {
                const isCurrent = activeBreakoutId === room.id;
                return (
                  <div
                    key={room.id}
                    className="p-3.5 rounded-2xl bg-[#28292a] border border-white/5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold text-xs">
                        {room.name[0]}
                      </div>
                      <span className="text-sm font-medium text-white">{room.name}</span>
                    </div>

                    {breakoutOpenStatus && (
                      <button
                        type="button"
                        onClick={() => (isCurrent ? onLeaveRoom?.() : onJoinRoom?.(room.id))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          isCurrent
                            ? 'bg-amber-600 hover:bg-amber-700 text-white'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                        }`}
                      >
                        {isCurrent ? 'Leave to Main' : 'Join Room'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Host View */
            <div className="space-y-4">
              {/* Room Configuration */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Rooms & Custom Names</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoDistribute}
                      className="flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 transition cursor-pointer"
                      title="Distribute attendees evenly"
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>Auto Assign</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddRoom}
                      className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 transition cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Room</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {rooms.map((room, index) => (
                    <div
                      key={room.id}
                      className="flex items-center gap-2 p-2 rounded-xl bg-[#28292a] border border-white/5"
                    >
                      <span className="w-6 text-center text-xs text-slate-400 font-mono">#{index + 1}</span>
                      <input
                        type="text"
                        value={room.name}
                        onChange={(e) => handleRoomNameChange(room.id, e.target.value)}
                        className="flex-1 bg-transparent border-none text-white text-xs focus:outline-none"
                      />
                      {rooms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRoom(room.id)}
                          className="p-1 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                          title="Remove Room"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Participant Assignments */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-300">
                  Assign Participants ({participantsList.length} in meeting)
                </span>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {participantsList.length === 0 ? (
                    <p className="text-xs text-slate-500 italic p-2">
                      No other participants currently in meeting. You can open rooms anytime.
                    </p>
                  ) : (
                    participantsList.map((p) => (
                      <div
                        key={p.socketId}
                        className="flex items-center justify-between p-2 rounded-xl bg-[#28292a] border border-white/5 text-xs"
                      >
                        <span className="text-slate-200 truncate max-w-[200px]">{p.user?.name || 'Participant'}</span>
                        <select
                          value={assignments[p.socketId] || ''}
                          onChange={(e) => handleParticipantAssign(p.socketId, e.target.value)}
                          className="bg-[#1e1f20] border border-white/10 text-white rounded-lg px-2 py-1 text-xs focus:outline-none"
                        >
                          <option value="">Unassigned</option>
                          {rooms.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Broadcast Announcement to All Breakout Rooms */}
              {breakoutOpenStatus && (
                <form onSubmit={handleSendAnnouncement} className="p-3 rounded-2xl bg-[#28292a] border border-white/5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <Megaphone className="w-3.5 h-3.5 text-amber-400" />
                    <span>Broadcast Announcement to All Rooms</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={announcementText}
                      onChange={(e) => setAnnouncementText(e.target.value)}
                      placeholder="e.g. 5 minutes remaining..."
                      className="flex-1 bg-[#1e1f20] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!announcementText.trim()}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                    >
                      Broadcast
                    </button>
                  </div>
                  {broadcastSent && (
                    <span className="text-[10px] text-emerald-400">Announcement broadcasted!</span>
                  )}
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {isHost && (
          <div className="pt-3 border-t border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Duration:</span>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="bg-[#28292a] border border-white/10 text-white rounded-lg px-2 py-0.5 text-xs focus:outline-none"
              >
                <option value={5}>5 mins</option>
                <option value={10}>10 mins</option>
                <option value={15}>15 mins</option>
                <option value={30}>30 mins</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleCreateAndOpen}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition cursor-pointer shadow-lg shadow-indigo-600/25 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Open Breakout Rooms</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default BreakoutRoomsModal;
