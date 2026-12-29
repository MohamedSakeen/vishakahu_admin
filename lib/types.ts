export interface GalleryCategory {
  id: string;
  name: string;
  created_at?: string;
}

export interface GalleryImage {
  id: string;
  public_id: string;
  secure_url: string;
  category: string;
  is_pinned?: boolean;
  created_at: string;
}

export interface StudentRegistration {
  id: string | number;
  name: string;
  email: string;
  phone: string;
  created_at: string;
}
