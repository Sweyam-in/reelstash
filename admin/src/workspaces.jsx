import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { mediaHref } from './appLinks';

// Opens an app path from a notification or the recently added list: the console's own pages
// (/admin, /files, /downloads) route in place, anything else loads the media library.
export function useOpenLink() {
  const navigate = useNavigate();
  return useCallback(path => {
    if (/^\/(admin|files|downloads)(?=\/|$|\?)/.test(path)) navigate(path);
    else window.location.assign(mediaHref(path));
  }, [navigate]);
}
