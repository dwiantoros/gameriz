import { MediaLibrary } from '../components/MediaLibrary';
import { useApp } from '../App';

export function MediaPage() {
  const { me } = useApp();
  return (
    <div>
      <p className="page-intro">Gambar dikompres otomatis ke WebP (400/800/1600 px) di browser sebelum diunggah. Isi alt text agar ramah SEO dan aksesibel.</p>
      <MediaLibrary canDelete={me.role !== 'writer'} />
    </div>
  );
}
