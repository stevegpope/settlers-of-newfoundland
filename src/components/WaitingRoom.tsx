import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Play } from 'lucide-react';
import { PLAYER_COLOR_META } from '../shared/catanRules.ts';
import type { PlayerColor, RoomSummary } from '../shared/types.ts';

interface WaitingRoomProps {
  room: RoomSummary;
  yourPlayerId: string | null;
  yourSeatIndex: number | null;
  onClaimSeat: (seatIndex: number) => void;
  onUpdateLobby: (patch: {
    name?: string;
    color?: PlayerColor;
    mapVariant?: 'stock' | 'shuffled';
    maxPlayers?: number;
    isOpen?: boolean;
  }) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  errorMessage: string | null;
}

const ALL_COLORS: PlayerColor[] = ['crimson', 'cobalt', 'gold', 'emerald'];

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  room,
  yourSeatIndex,
  onClaimSeat,
  onUpdateLobby,
  onStartGame,
  onLeaveRoom,
  errorMessage,
}) => {
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);

  const mySeat = room.players.find((p) => p.seatIndex === yourSeatIndex) || null;
  const isHost = Boolean(mySeat?.isHost);
  const [draftName, setDraftName] = useState(mySeat?.name || '');

  useEffect(() => {
    if (mySeat?.name) setDraftName(mySeat.name);
  }, [mySeat?.name]);

  useEffect(() => {
    fetch('/api/network-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { port: number; lanAddresses: string[] } | null) => {
        if (data?.lanAddresses?.length) {
          setLanUrls(data.lanAddresses.map((ip) => `http://${ip}:${data.port}/?room=${room.code}`));
        }
      })
      .catch(() => {});
  }, [room.code]);

  const shareUrl = `${window.location.origin}/?room=${room.code}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback ignored
    }
  };

  const openSeats = Math.max(0, room.maxPlayers - room.players.length);
  const canStart = isHost;

  return (
    <div className="min-h-screen bg-[#0B1E30] flex flex-col">
      <header className="w-full border-b border-white/10 bg-[#081726]/90">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-xl font-bold text-[#F7F3EA] whitespace-nowrap shrink-0">
            Settlers of Newfoundland
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#C8D4E0] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Leave Room
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-8 md:py-12">
        <div className="rounded-2xl bg-[#FAF6EE] border border-[#DED3BD] shadow-2xl p-6 md:p-8 space-y-6">
          {errorMessage && (
            <div className="rounded-xl bg-[#FDF2F1] border border-[#E6B2AF] px-4 py-3 text-sm text-[#9B2822]">
              {errorMessage}
            </div>
          )}

          {/* Room Code & Share Link */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E5DEC9]">
            <div>
              <div className="text-xs font-medium text-[#5E6C7A]">
                {room.resumedFromSaveName
                  ? `Resuming Saved Game · ${room.resumedFromSaveName}`
                  : `${room.isOpen ? 'Open Online Room' : 'Private Code Room'} · ${
                      room.mapVariant === 'stock' ? 'Classic Newfoundland Map' : 'Randomized Map'
                    }`}
              </div>
              <div className="flex items-baseline gap-3 mt-1">
                <h1 className="font-display text-3xl font-bold text-[#152432]">
                  Room <span className="font-mono-num tracking-wider">{room.code}</span>
                </h1>
              </div>
              {lanUrls.length > 0 && window.location.hostname === 'localhost' && (
                <p className="text-xs text-[#5E6C7A] mt-1 font-mono-num">
                  Local Wi-Fi URL: {lanUrls[0]}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#CFC3AB] text-sm font-semibold text-[#152432] hover:bg-[#F2ECE0] transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-4 h-4 text-[#1F7A52]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Invite Link Copied' : 'Copy Invite Link'}
            </button>
          </div>

          {/* Host Configuration (New Game Only) */}
          {isHost && !room.resumedFromSaveName && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-6 border-b border-[#E5DEC9]">
              <div>
                <span className="block text-xs font-semibold text-[#4E5C6A] mb-1.5">
                  Max Players
                </span>
                <div className="grid grid-cols-3 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={n < room.players.length}
                      onClick={() => onUpdateLobby({ maxPlayers: n })}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors disabled:opacity-40 ${
                        room.maxPlayers === n
                          ? 'bg-white text-[#152432] shadow-xs'
                          : 'text-[#556370]'
                      }`}
                    >
                      {n}P
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#4E5C6A] mb-1.5">
                  Island Layout
                </span>
                <div className="grid grid-cols-2 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateLobby({ mapVariant: 'stock' })}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      room.mapVariant === 'stock'
                        ? 'bg-white text-[#152432] shadow-xs'
                        : 'text-[#556370]'
                    }`}
                  >
                    Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLobby({ mapVariant: 'shuffled' })}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      room.mapVariant === 'shuffled'
                        ? 'bg-white text-[#152432] shadow-xs'
                        : 'text-[#556370]'
                    }`}
                  >
                    Shuffled
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#4E5C6A] mb-1.5">
                  Room Listing
                </span>
                <div className="grid grid-cols-2 gap-1 bg-[#EDE6D6] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateLobby({ isOpen: true })}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      room.isOpen ? 'bg-white text-[#152432] shadow-xs' : 'text-[#556370]'
                    }`}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLobby({ isOpen: false })}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      !room.isOpen ? 'bg-white text-[#152432] shadow-xs' : 'text-[#556370]'
                    }`}
                  >
                    Code Only
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Player Seats */}
          <div className="space-y-3">
            <h2 className="font-semibold text-base text-[#152432]">
              Players ({room.players.length} / {room.maxPlayers})
            </h2>

            <div className="divide-y divide-[#E6DEC9] rounded-xl border border-[#DFD4BE] bg-white">
              {room.players.map((p) => {
                const isYou = p.seatIndex === yourSeatIndex;
                const colorMeta = PLAYER_COLOR_META[p.color];
                const takenColors = new Set(
                  room.players.filter((o) => o.seatIndex !== p.seatIndex).map((o) => o.color)
                );

                return (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full shrink-0"
                        style={{ backgroundColor: colorMeta.hex }}
                      />
                      {isYou && !room.resumedFromSaveName ? (
                        <input
                          type="text"
                          maxLength={24}
                          value={draftName}
                          onChange={(e) => {
                            setDraftName(e.target.value);
                            onUpdateLobby({ name: e.target.value });
                          }}
                          className="rounded-lg border border-[#D4C8B0] bg-[#FAF6EE] px-2.5 py-1 text-sm font-semibold text-[#152432] focus:outline-none focus:ring-2 focus:ring-[#C26D2D]"
                        />
                      ) : (
                        <span className="font-semibold text-sm text-[#152432] truncate">
                          {p.name}
                        </span>
                      )}
                      <span className="text-xs text-[#647280] whitespace-nowrap">
                        {p.isHost ? 'Host' : 'Player'}
                        {isYou ? ' · You' : ''}
                        {!p.claimedByToken ? ' · Open Seat' : p.connected ? '' : ' · Offline'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isYou && !room.resumedFromSaveName && (
                        <div className="flex items-center gap-1.5">
                          {ALL_COLORS.map((c) => {
                            const disabled = takenColors.has(c);
                            const selected = p.color === c;
                            return (
                              <button
                                key={c}
                                type="button"
                                disabled={disabled}
                                onClick={() => onUpdateLobby({ color: c })}
                                title={PLAYER_COLOR_META[c].label}
                                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                                  selected
                                    ? 'border-[#152432] scale-110'
                                    : 'border-transparent opacity-80 hover:opacity-100'
                                } disabled:opacity-20`}
                                style={{ backgroundColor: PLAYER_COLOR_META[c].hex }}
                              />
                            );
                          })}
                        </div>
                      )}

                      {room.resumedFromSaveName && !p.claimedByToken && (
                        <button
                          type="button"
                          onClick={() => onClaimSeat(p.seatIndex)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#C26D2D] text-white text-xs font-semibold hover:bg-[#AD5E23] transition-colors"
                        >
                          Claim Seat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {Array.from({ length: Math.max(0, room.maxPlayers - room.players.length) }).map(
                (_, i) => (
                  <div key={`empty_${i}`} className="px-4 py-3.5 text-sm text-[#7A8694]">
                    Open seat — will be filled by an AI player on start
                  </div>
                )
              )}
            </div>
          </div>

          {/* Start Action */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-[#5E6C7A]">
              {isHost
                ? openSeats > 0
                  ? `Start anytime — ${openSeats} empty ${openSeats === 1 ? 'seat' : 'seats'} will be filled by AI players.`
                  : 'Everyone ready? Start whenever you are set.'
                : 'Waiting for the host to start the game.'}
            </p>
            {isHost && (
              <button
                type="button"
                onClick={onStartGame}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1F4466] transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                {room.resumedFromSaveName ? 'Resume Match' : 'Start Game'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
