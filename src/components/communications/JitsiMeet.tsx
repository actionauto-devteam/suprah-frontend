'use client';

import React from 'react';
import { JitsiMeeting } from '@jitsi/react-sdk';
import { startMeetingBackgroundAudio, stopMeetingBackgroundAudio } from '@/lib/meet-background-audio';
import { MeetBackgroundHint } from '@/components/suprah-meet/MeetBackgroundHint';

interface JitsiMeetProps {
  roomName: string;
  displayName: string;
  email?: string;
  avatarUrl?: string;
  jwt?: string;
  domain?: string;
  onClose: () => void;
  onError?: (error: any) => void;
}

export function JitsiMeet({ roomName, displayName, email, avatarUrl, jwt, domain, onClose }: JitsiMeetProps) {
  const resolvedDomain = domain || process.env.NEXT_PUBLIC_JITSI_DOMAIN || '8x8.vc';
  const hasJoined = React.useRef(false);

  React.useEffect(() => () => { void stopMeetingBackgroundAudio(); }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black">
      <MeetBackgroundHint />
      <JitsiMeeting
        domain={resolvedDomain}
        roomName={roomName}
        jwt={jwt}
        configOverwrite={{
          prejoinPageEnabled: false,
          startWithAudioMuted: false,
          disableModeratorIndicator: false,
          disableDeepLinking: true,
          disableInviteFunctions: true,
          enableEmailInStats: false,
          toolbarButtons: ['microphone', 'camera', 'closedcaptions', 'desktop', 'fullscreen', 'fodeviceselection', 'hangup', 'profile', 'chat', 'recording', 'settings', 'raisehand', 'videoquality', 'filmstrip', 'tileview', 'select-background', 'mute-everyone', 'security'],
        }}
        interfaceConfigOverwrite={{
          DISABLE_JOIN_LEAVE_NOTIFICATIONS: false,
          SHOW_JITSI_WATERMARK: false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          MOBILE_APP_PROMO: false,
          DEFAULT_REMOTE_DISPLAY_NAME: 'Team Member',
        }}
        userInfo={{ displayName, email: email || '' }}
        onApiReady={(externalApi) => {
          if (avatarUrl) {
            try { externalApi.executeCommand('avatarUrl', avatarUrl); } catch { }
          }
          externalApi.addEventListeners({
            videoConferenceJoined: () => {
              hasJoined.current = true;
              void startMeetingBackgroundAudio({ microphone: true });
            },
            videoConferenceLeft: () => {
              void stopMeetingBackgroundAudio();
              if (hasJoined.current) onClose();
            },
          });
        }}
        onReadyToClose={onClose}
        getIFrameRef={(iframeRef) => {
          iframeRef.style.height = '100dvh';
          iframeRef.style.width = '100dvw';
        }}
      />
    </div>
  );
}
