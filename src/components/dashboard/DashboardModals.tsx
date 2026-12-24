import React from 'react';
import { VocalProfile } from '../../types';
import { formatMemberDisplayName } from '../../utils/memberNameUtils';
import { applySkillsMutationToProfile } from '../../utils/memberSkillsUtils';
import { AvailabilityRequestModal } from '../AvailabilityRequestModal';
import { MemberSkillsModal, MemberSkillsModalTab } from '../MemberSkillsModal';
import { VocalTessituraModal } from '../VocalTessituraModal';

export interface DashboardModalsProps {
  canManagePlanning: boolean;
  currentMemberRecord: any;
  draftInstruments: string[];
  draftRegieRoles: string[];
  draftVocalProfile: VocalProfile | null;
  draftVocalRoles: string[];
  isEditingProfile: boolean;
  isRequestModalOpen: boolean;
  isSuperAdmin: boolean;
  isTessituraOpen: boolean;
  setDraftInstruments: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftRegieRoles: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftVocalProfile: React.Dispatch<React.SetStateAction<VocalProfile | null>>;
  setDraftVocalRoles: React.Dispatch<React.SetStateAction<string[]>>;
  setIsRequestModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsTessituraOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSkillsModalTab: React.Dispatch<React.SetStateAction<MemberSkillsModalTab | null>>;
  skillsModalTab: MemberSkillsModalTab | null;
}

export const DashboardModals: React.FC<DashboardModalsProps> = ({
  canManagePlanning,
  currentMemberRecord,
  draftInstruments,
  draftRegieRoles,
  draftVocalProfile,
  draftVocalRoles,
  isEditingProfile,
  isRequestModalOpen,
  isSuperAdmin,
  isTessituraOpen,
  setDraftInstruments,
  setDraftRegieRoles,
  setDraftVocalProfile,
  setDraftVocalRoles,
  setIsRequestModalOpen,
  setIsTessituraOpen,
  setSkillsModalTab,
  skillsModalTab,
}) => {
  return (
    <>
      {/* Modales associées */}
      {canManagePlanning && (
        <AvailabilityRequestModal
          isOpen={isRequestModalOpen}
          onClose={() => setIsRequestModalOpen(false)}
        />
      )}

      <VocalTessituraModal
        isOpen={isTessituraOpen}
        memberName={formatMemberDisplayName(currentMemberRecord, 'Membre')}
        initialProfile={draftVocalProfile}
        onClose={() => setIsTessituraOpen(false)}
        onApply={(profile) => {
          setDraftVocalProfile(profile);
          setIsTessituraOpen(false);
        }}
      />

      {isSuperAdmin && (
        <MemberSkillsModal
          isOpen={Boolean(isEditingProfile && skillsModalTab !== null)}
          initialTab={skillsModalTab || 'instruments'}
          onClose={() => setSkillsModalTab(null)}
          onAfterSave={(mutation) => {
            const synced = applySkillsMutationToProfile(
              draftInstruments,
              draftVocalRoles,
              mutation,
              draftVocalProfile,
              draftRegieRoles
            );
            if (synced.changed) {
              setDraftInstruments(synced.instruments);
              setDraftVocalRoles(synced.vocalRoles);
              setDraftRegieRoles(synced.regieRoles);
              if (synced.vocalProfileChanged) {
                setDraftVocalProfile(synced.vocalProfile);
              }
            }
          }}
        />
      )}
    </>
  );
};
