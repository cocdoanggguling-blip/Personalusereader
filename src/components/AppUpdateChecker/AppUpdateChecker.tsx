import { useCallback, useState } from 'react';
import DeviceInfo from 'react-native-device-info';

import AppUpdateDialog from './AppUpdateDialog';
import { useAppUpdateChecker } from './useAppUpdateChecker';

const AppUpdateChecker = () => {
  const { ignoreVersion, isNewVersion, latestRelease } = useAppUpdateChecker();
  const [dismissedVersion, setDismissedVersion] = useState<string>();

  const versionTag = latestRelease?.tag_name;

  const dismissUpdate = useCallback(() => {
    setDismissedVersion(versionTag);
  }, [versionTag]);

  const ignoreUpdate = useCallback(() => {
    if (versionTag) {
      ignoreVersion(versionTag);
    }
  }, [ignoreVersion, versionTag]);

  // The personal build is a separate app. An official update would be installed
  // over the official app instead, so don't offer it here.
  if (
    DeviceInfo.getBundleId().endsWith('.pribadi') ||
    !isNewVersion ||
    !latestRelease ||
    dismissedVersion === latestRelease.tag_name
  ) {
    return null;
  }

  return (
    <AppUpdateDialog
      release={latestRelease}
      onDismiss={dismissUpdate}
      onIgnore={ignoreUpdate}
    />
  );
};

export default AppUpdateChecker;
