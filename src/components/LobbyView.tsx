import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Globe,
  RefreshCw,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  MAP_VARIANT_BUTTON_LABELS,
  MAP_VARIANT_LABELS,
  PLAYER_COLOR_META,
} from '../shared/catanRules.ts';
import type { MapVariant, PlayerColor, RoomSummary, SavedGameRecord } from '../shared/types.ts';

interface LobbyViewProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  savedGames: SavedGameRecord[];
  onCreateOnlineRoom: (opts: {
    mapVariant: MapVariant;
    maxPlayers: number;
    isOpen: boolean;
  }) => void;
  onJoinOnlineRoom: (code: string) => void;
  onResumeOnline: (record: SavedGameRecord) => void;
  onResumeLocal: (record: SavedGameRecord) => void;
  onDeleteSave: (saveId: string) => void;
  onImportSave: (jsonText: string) => void;
  onStartPassAndPlay: (opts: {
    players: Array<{ name: string; color: PlayerColor }>;
    mapVariant: MapVariant;
  }) => void;
  onOpenRules: () => void;
  connectionError: string | null;
}

const DEFAULT_COLORS: PlayerColor[] = ['crimson', 'cobalt', 'gold', 'emerald'];

export const LobbyView: React.FC<LobbyViewProps> = ({
  playerName,
  onChangePlayerName,
  savedGames,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onResumeOnline,
  onResumeLocal,
  onDeleteSave,
  onImportSave,
  onStartPassAndPlay,
  onOpenRules,
  connectionError,
}) => {
  const [activeTab, setActiveTab] = useState<'online' | 'local' | 'saves'>('online');
  const [joinCode, setJoinCode] = useState('');
  const [mapVariant, setMapVariant] = useState<MapVariant>('shuffled');
  const [maxPlayers, setMaxPlayers] = useState<number>(2);
  const [isOpenRoom, setIsOpenRoom] = useState<boolean>(true);
  const [openRooms, setOpenRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState<boolean>(false);

  // Pass & Play state
  const [localCount, setLocalCount] = useState<number>(2);
  const [localNames, setLocalNames] = useState<string[]>([
    playerName || '',
    '',
    '',
    '',
  ]);
  const [localMapVariant, setLocalMapVariant] = useState<MapVariant>('shuffled');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchOpenRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: RoomSummary[] };
        setOpenRooms(data.rooms || []);
      }
    } catch {
      // ignore fetch error when offline
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchOpenRooms();
    const timer = window.setInterval(fetchOpenRooms, 6000);
    return () => window.clearInterval(timer);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportSave(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportSave = (save: SavedGameRecord) => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `settlers-newfoundland-turn-${save.turnNumber}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#0B1E30] text-[#1A242F] flex flex-col">
      {/* Top Bar (3-zone contract) */}
      <header className="w-full border-b border-white/10 bg-[#081726]/90 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-xl font-bold text-[#F7F3EA] whitespace-nowrap shrink-0">
            Settlers of Newfoundland
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#C8D4E0]">
            <button
              type="button"
              onClick={() => setActiveTab('online')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'online' ? 'text-white underline underline-offset-4' : ''
              }`}
            >
              Online Tables
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('local')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'local' ? 'text-white underline underline-offset-4' : ''
              }`}
            >
              Pass & Play
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('saves')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'saves' ? 'text-white underline underline-offset-4' : ''
              }`}
            >
              Saved Games ({savedGames.length})
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4" />
              Game Rules
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 md:py-12">
        {/* Hero Intro */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 text-[#F7F3EA] space-y-5">
            <p className="text-xs font-medium tracking-wide text-[#B7C7D6]">
              Island of Newfoundland · 19-Hex Catan Edition
            </p>
            <h1 className="font-display text-4xl md:text-5xl font-bold leading-tight text-balance">
              Settle the Rock across open water.
            </h1>
            <p className="text-base text-[#C6D4E1] leading-relaxed max-w-md">
              Build settlements from Gros Morne to St. John&apos;s using classic Catan rules,
              harbor trades, and development cards. Play live online with open rooms or resume saved
              matches anytime.
            </p>

            {/* Quick Mode Switcher for smaller screens & direct tab access */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveTab('online')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'online'
                    ? 'bg-[#F7F3EA] text-[#152432]'
                    : 'bg-white/10 text-[#E2E8F0] hover:bg-white/15'
                }`}
              >
                Online Multiplayer
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('local')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'local'
                    ? 'bg-[#F7F3EA] text-[#152432]'
                    : 'bg-white/10 text-[#E2E8F0] hover:bg-white/15'
                }`}
              >
                Pass & Play
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('saves')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'saves'
                    ? 'bg-[#F7F3EA] text-[#152432]'
                    : 'bg-white/10 text-[#E2E8F0] hover:bg-white/15'
                }`}
              >
                Saved Games ({savedGames.length})
              </button>
            </div>

            {/* Map preview summary */}
            <div className="rounded-2xl border border-white/10 bg-[#0F273E] p-5 mt-4" data-testid="map-preview-card">
              <div className="text-xs font-semibold text-[#E8D4AC] mb-2">
                {mapVariant === 'original'
                  ? 'Original Catan Map'
                  : mapVariant === 'stock'
                    ? 'Classic Newfoundland Island'
                    : 'Randomized Newfoundland Island'}
              </div>
              <p className="text-xs text-[#B6C6D5] leading-relaxed">
                {mapVariant === 'original'
                  ? 'The classic 3-4-5-4-3 Catan island with its standard terrain layout, framed over a Newfoundland map background. Water replaces the desert, with 9 coastal ports.'
                  : mapVariant === 'stock'
                    ? 'The original Newfoundland-shaped island with fixed terrain and number positions, open water where the desert used to be, and 9 coastal ports for 3:1 and 2:1 trades.'
                    : 'Every game reshuffles the standard Catan tile mix and number tokens, keeping 6s and 8s apart. The former desert is now open water, ringed by 9 coastal ports offering 3:1 generic and 2:1 resource trades.'}
              </p>
            </div>
          </div>

          {/* Right Action Card */}
          <div className="lg:col-span-7 rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] shadow-2xl p-6 md:p-8">
            {connectionError && (
              <div className="mb-5 rounded-xl bg-[#FDF2F1] border border-[#E6B2AF] px-4 py-3 text-sm text-[#9B2822]">
                {connectionError}
              </div>
            )}

            {activeTab === 'online' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#152432]">
                    Online Multiplayer
                  </h2>
                  <p className="text-sm text-[#586573] mt-1">
                    Host an open table for anyone to join, or connect privately with a 4-letter room
                    code.
                  </p>
                </div>

                {/* Player Name */}
                <div>
                  <label
                    htmlFor="player-name-input"
                    className="block text-sm font-semibold text-[#1A242F] mb-1.5"
                  >
                    Your Settler Name
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={24}
                    value={playerName}
                    onChange={(e) => onChangePlayerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-lg border border-[#D4C8B0] bg-white px-3.5 py-2.5 text-sm text-[#1A242F] focus:outline-none focus:ring-2 focus:ring-[#C26D2D]"
                  />
                </div>

                {/* Host Settings */}
                <div className="pt-4 border-t border-[#E6DEC9] space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-base text-[#152432]">Host a New Table</h3>
                    <span className="text-xs text-[#647280]">2 to 4 players</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <span className="block text-xs font-medium text-[#566370] mb-1">
                        Seat Limit
                      </span>
                      <div className="grid grid-cols-3 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                        {[2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setMaxPlayers(n)}
                            className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                              maxPlayers === n
                                ? 'bg-white text-[#152432] shadow-xs'
                                : 'text-[#556370] hover:text-[#152432]'
                            }`}
                          >
                            {n}P
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[#4E5C6A] mb-1.5">
                        Map Layout
                      </span>
                      <div className="grid grid-cols-3 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                        {(['stock', 'shuffled', 'original'] as MapVariant[]).map((variant) => (
                          <button
                            key={variant}
                            type="button"
                            onClick={() => setMapVariant(variant)}
                            title={
                              variant === 'original'
                                ? 'Original 3-4-5-4-3 Catan island with Newfoundland as the background'
                                : MAP_VARIANT_LABELS[variant]
                            }
                            className={`py-1.5 px-1 text-[11px] leading-tight font-semibold rounded-md transition-colors ${
                              mapVariant === variant
                                ? 'bg-white text-[#152432] shadow-xs'
                                : 'text-[#556370] hover:text-[#152432]'
                            }`}
                          >
                            {MAP_VARIANT_BUTTON_LABELS[variant]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#566370] mb-1">
                        Visibility
                      </span>
                      <div className="grid grid-cols-2 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setIsOpenRoom(true)}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                            isOpenRoom
                              ? 'bg-white text-[#152432] shadow-xs'
                              : 'text-[#556370] hover:text-[#152432]'
                          }`}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsOpenRoom(false)}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                            !isOpenRoom
                              ? 'bg-white text-[#152432] shadow-xs'
                              : 'text-[#556370] hover:text-[#152432]'
                          }`}
                        >
                          Code Only
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onCreateOnlineRoom({ mapVariant, maxPlayers, isOpen: isOpenRoom })
                    }
                    className="w-full py-3 px-4 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors flex items-center justify-center gap-2"
                  >
                    <Globe className="w-4 h-4" />
                    Host Online Room
                  </button>
                </div>

                {/* Join by Code */}
                <div className="pt-4 border-t border-[#E6DEC9] space-y-3">
                  <h3 className="font-semibold text-base text-[#152432]">Join by Room Code</h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (joinCode.trim().length >= 2) {
                        onJoinOnlineRoom(joinCode.trim().toUpperCase());
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Enter 4-letter code"
                      className="flex-1 rounded-lg border border-[#D4C8B0] bg-white px-3.5 py-2.5 text-sm font-mono-num uppercase tracking-wider text-[#1A242F] focus:outline-none focus:ring-2 focus:ring-[#C26D2D]"
                    />
                    <button
                      type="submit"
                      disabled={joinCode.trim().length < 2}
                      className="px-5 py-2.5 rounded-lg bg-[#C26D2D] text-white text-sm font-semibold hover:bg-[#AD5E23] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                    >
                      Join Room
                    </button>
                  </form>
                </div>

                {/* Live Open Tables */}
                <div className="pt-4 border-t border-[#E6DEC9] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-base text-[#152432]">Open Online Rooms</h3>
                    <button
                      type="button"
                      onClick={fetchOpenRooms}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A5A6A] hover:text-[#152432] transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  {openRooms.length === 0 ? (
                    <p className="text-sm text-[#687582] py-3">
                      No open rooms waiting right now. Host a table above to start one.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6DEC9] rounded-xl border border-[#E0D6C1] bg-white">
                      {openRooms.map((room) => (
                        <div
                          key={room.code}
                          className="flex items-center justify-between gap-4 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[#152432] truncate">
                              Room {room.code}
                              {room.resumedFromSaveName
                                ? ` · ${room.resumedFromSaveName}`
                                : ''}
                            </div>
                            <div className="text-xs text-[#5E6C7A] mt-0.5">
                              {room.players[0]?.name || 'Host'} · {room.players.length}/
                              {room.maxPlayers} players ·{' '}
                              {MAP_VARIANT_LABELS[room.mapVariant]}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onJoinOnlineRoom(room.code)}
                            className="px-4 py-2 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#1F4466] transition-colors whitespace-nowrap shrink-0"
                          >
                            Join Table
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'local' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#152432]">
                    Pass &amp; Play (This Device)
                  </h2>
                  <p className="text-sm text-[#586573] mt-1">
                    Share one screen on the couch. Includes a privacy curtain between turns so
                    resource hands stay secret.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-xs font-semibold text-[#4E5C6A] mb-1.5">
                      Number of Players
                    </span>
                    <div className="grid grid-cols-3 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setLocalCount(n)}
                          className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                            localCount === n
                              ? 'bg-white text-[#152432] shadow-xs'
                              : 'text-[#556370] hover:text-[#152432]'
                          }`}
                        >
                          {n} Players
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#4E5C6A] mb-1.5">
                      Map Layout
                    </span>
                    <div className="grid grid-cols-3 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                      {(['stock', 'shuffled', 'original'] as MapVariant[]).map((variant) => (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setLocalMapVariant(variant)}
                          title={
                            variant === 'original'
                              ? 'Original 3-4-5-4-3 Catan island with Newfoundland as the background'
                              : MAP_VARIANT_LABELS[variant]
                          }
                          className={`py-1.5 px-1 text-[11px] leading-tight font-semibold rounded-md transition-colors ${
                            localMapVariant === variant
                              ? 'bg-white text-[#152432] shadow-xs'
                              : 'text-[#556370] hover:text-[#152432]'
                          }`}
                        >
                          {MAP_VARIANT_BUTTON_LABELS[variant]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {Array.from({ length: localCount }).map((_, idx) => {
                    const color = DEFAULT_COLORS[idx];
                    const meta = PLAYER_COLOR_META[color];
                    return (
                      <div key={idx} className="flex items-center gap-3">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.hex }}
                          title={meta.label}
                        />
                        <input
                          type="text"
                          maxLength={24}
                          value={localNames[idx]}
                          onChange={(e) => {
                            const next = [...localNames];
                            next[idx] = e.target.value;
                            setLocalNames(next);
                          }}
                          placeholder={`Player ${idx + 1} — leave blank for AI`}
                          className="flex-1 rounded-lg border border-[#D4C8B0] bg-white px-3.5 py-2 text-sm text-[#1A242F] focus:outline-none focus:ring-2 focus:ring-[#C26D2D]"
                        />
                        <span className="text-xs text-[#647280] w-28 text-right hidden sm:inline">
                          {meta.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onStartPassAndPlay({
                      mapVariant: localMapVariant,
                      players: Array.from({ length: localCount }).map((_, idx) => ({
                        name: localNames[idx].trim(),
                        color: DEFAULT_COLORS[idx],
                      })),
                    })
                  }
                  className="w-full py-3 px-4 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors flex items-center justify-center gap-2"
                >
                  <Users className="w-4 h-4" />
                  Start Pass &amp; Play Game
                </button>
              </div>
            )}

            {activeTab === 'saves' && (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#152432]">
                      Local Saved Games
                    </h2>
                    <p className="text-sm text-[#586573] mt-1">
                      Resume any saved match online with a room code or locally on this device.
                    </p>
                  </div>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CFC3AB] bg-white text-xs font-semibold text-[#1A242F] hover:bg-[#F3ECE0] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import Save
                    </button>
                  </div>
                </div>

                {savedGames.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D3C7AF] bg-white/60 p-8 text-center">
                    <p className="text-sm font-medium text-[#3A4856]">No saved games yet.</p>
                    <p className="text-xs text-[#687582] mt-1">
                      Games auto-save on your device as you play, or you can save manually anytime.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {savedGames.map((save) => (
                      <div
                        key={save.saveId}
                        className="rounded-xl border border-[#DFD4BE] bg-white p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-semibold text-sm text-[#152432]">
                              {save.saveName}
                            </h3>
                            <div className="text-xs text-[#5E6C7A] mt-0.5 font-mono-num">
                              Turn {save.turnNumber} ·{' '}
                              {new Date(save.savedAt).toLocaleString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleExportSave(save)}
                              className="p-2 rounded-lg text-[#566370] hover:bg-[#F2ECE1] hover:text-[#152432] transition-colors"
                              title="Download save JSON"
                              aria-label="Export save file"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSave(save.saveId)}
                              className="p-2 rounded-lg text-[#7A5050] hover:bg-[#FDF2F1] hover:text-[#A82822] transition-colors"
                              title="Delete saved game"
                              aria-label="Delete saved game"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#344250]">
                          {save.playerSummaries.map((p) => (
                            <span key={p.id} className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: PLAYER_COLOR_META[p.color].hex }}
                              />
                              <span className="font-medium">{p.name}</span>
                              <span className="font-mono-num text-[#647280]">{p.publicVp} VP</span>
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onResumeOnline(save)}
                            className="px-3.5 py-2 rounded-lg bg-[#17334D] text-white text-xs font-semibold hover:bg-[#1F4466] transition-colors whitespace-nowrap shrink-0"
                          >
                            Resume Online
                          </button>
                          <button
                            type="button"
                            onClick={() => onResumeLocal(save)}
                            className="px-3.5 py-2 rounded-lg border border-[#CFC3AB] bg-[#FAF6EE] text-[#1A242F] text-xs font-semibold hover:bg-[#EFE7D8] transition-colors whitespace-nowrap shrink-0"
                          >
                            Resume Pass &amp; Play
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
