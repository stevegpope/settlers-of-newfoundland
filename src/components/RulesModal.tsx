import React from 'react';
import { X } from 'lucide-react';
import { ResourceIcon } from './ResourceIcon.tsx';

export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07131E]/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#FAF6EE] text-[#1A242F] border border-[#D9CEB8] shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E5DEC9]">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#152432]">
              Settlers of Newfoundland Rules
            </h2>
            <p className="text-sm text-[#566370] mt-1">
              Classic Settlers of Catan rules played on the 19-hex Island of Newfoundland.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#4A5563] hover:bg-[#EDE6D6] transition-colors"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm leading-relaxed text-[#2C3A47]">
          <section>
            <h3 className="font-display text-base font-bold text-[#152432] mb-2">
              Victory Goal
            </h3>
            <p>
              First player to reach <strong>10 Victory Points</strong> on their turn wins. Points
              come from Settlements (1 VP), Cities (2 VP), Longest Road of 5+ connected roads (2 VP),
              Largest Army of 3+ played Knights (2 VP), and secret Victory Point Development Cards
              (1 VP each).
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-bold text-[#152432] mb-2">
              Building Costs
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white border border-[#E5DEC9] p-3">
                <div className="font-semibold text-[#152432]">Road · 0 VP</div>
                <div className="flex items-center gap-3 mt-1.5 text-xs text-[#4B5966]">
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="lumber" size={14} /> 1 Lumber
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="brick" size={14} /> 1 Brick
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-[#E5DEC9] p-3">
                <div className="font-semibold text-[#152432]">Settlement · 1 VP</div>
                <div className="flex items-center flex-wrap gap-2.5 mt-1.5 text-xs text-[#4B5966]">
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="lumber" size={14} /> 1
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="brick" size={14} /> 1
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="wool" size={14} /> 1
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="grain" size={14} /> 1
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-[#E5DEC9] p-3">
                <div className="font-semibold text-[#152432]">City Upgrade · 2 VP</div>
                <div className="flex items-center gap-3 mt-1.5 text-xs text-[#4B5966]">
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="grain" size={14} /> 2 Grain
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="ore" size={14} /> 3 Ore
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-[#E5DEC9] p-3">
                <div className="font-semibold text-[#152432]">Development Card</div>
                <div className="flex items-center gap-3 mt-1.5 text-xs text-[#4B5966]">
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="wool" size={14} /> 1 Wool
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="grain" size={14} /> 1 Grain
                  </span>
                  <span className="flex items-center gap-1">
                    <ResourceIcon resource="ore" size={14} /> 1 Ore
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h3 className="font-display text-base font-bold text-[#152432] mb-2">
              Turn Order & Key Rules
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Setup Draft:</strong> Each player places 2 settlements and 2 roads in snake
                order. Your 2nd settlement grants 1 starting resource from each touching terrain hex.
              </li>
              <li>
                <strong>Distance Rule:</strong> Settlements must be at least 2 road edges away from
                any other settlement or city.
              </li>
              <li>
                <strong>Rolling 7 & Robber:</strong> Anyone holding more than 7 resource cards
                discards half (rounded down). The active player moves the Robber to block a hex and
                steals 1 random card from an adjacent opponent.
              </li>
              <li>
                <strong>Harbors & Trading:</strong> Trade 4:1 with the bank anytime, or build on a
                coastal dock for 3:1 generic or 2:1 specialized trades. You can also send live
                player-to-player trade offers on your turn.
              </li>
              <li>
                <strong>Development Cards:</strong> Maximum 1 action card per turn, and cards bought
                this turn cannot be played until your next turn.
              </li>
            </ul>
          </section>
        </div>

        <div className="mt-6 pt-4 border-t border-[#E5DEC9] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-[#17334D] text-white text-sm font-semibold hover:bg-[#1E4364] transition-colors"
          >
            Back to Table
          </button>
        </div>
      </div>
    </div>
  );
};
