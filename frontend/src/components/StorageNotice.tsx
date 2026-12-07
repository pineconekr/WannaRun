import { useState } from 'react';
import { useStorageBroken } from '../services/storage';

let dismissedThisSession = false;

export default function StorageNotice() {
  const broken = useStorageBroken();
  const [dismissed, setDismissed] = useState(dismissedThisSession);
  if (!broken || dismissed) return null;
  return <div className="wr-notice wr-storage-notice" role="status">
    <p>이 기기에 저장할 수 없어요. 사생활 보호 모드라면 앱을 닫을 때 로그인과 기록이 사라져요.</p>
    <button type="button" className="wr-link-button" onClick={() => { dismissedThisSession = true; setDismissed(true); }}>닫기</button>
  </div>;
}
