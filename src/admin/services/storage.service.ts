// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';

export const BUCKET_NAME = 'documents';

export async function uploadFile(file: File, path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false
    });

  if (error) {
    console.error('Error uploading file:', error);
    throw new Error(`Erreur lors de l'upload du fichier: ${error.message}`);
  }

  return data.path;
}

export async function downloadFile(path: string, filename: string): Promise<void> {
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .download(path);

  if (error) {
    console.error('Error downloading file:', error);
    throw new Error(`Erreur lors du téléchargement du fichier: ${error.message}`);
  }

  const url = window.URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export async function getPublicUrl(path: string): Promise<string> {
  const { data } = supabase.storage
    .from(BUCKET_NAME)
    .getPublicUrl(path);

  return data.publicUrl;
}

export async function deleteFile(path: string): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .remove([path]);

  if (error) {
    console.error('Error deleting file:', error);
    throw new Error(`Erreur lors de la suppression du fichier: ${error.message}`);
  }
}

class StorageService {
  async uploadFile(
    file: File,
    folder: 'devis' | 'factures' | 'contracts' | 'specs' | 'seo-reports' | 'other',
    clientId: string
  ): Promise<string> {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${folder}/${clientId}/${fileName}`;

    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (error) {
      console.error('Error uploading file:', error);
      throw new Error(`Erreur lors de l'upload du fichier: ${error.message}`);
    }

    const { data: { publicUrl } } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(data.path);

    return publicUrl;
  }

  async uploadPDF(
    pdfBlob: Blob,
    filename: string,
    folder: 'devis' | 'factures' | 'seo-reports',
    clientId: string
  ): Promise<string> {
    const filePath = `${folder}/${clientId}/${filename}`;

    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, pdfBlob, {
        contentType: 'application/pdf',
        cacheControl: '3600',
        upsert: true
      });

    if (error) {
      console.error('Error uploading PDF:', error);
      throw new Error(`Erreur lors de l'upload du PDF: ${error.message}`);
    }

    const { data: { publicUrl } } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(data.path);

    return publicUrl;
  }

  async deleteFile(fileUrl: string): Promise<void> {
    const filePath = this.extractPathFromUrl(fileUrl);

    if (!filePath) {
      throw new Error('URL de fichier invalide');
    }

    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .remove([filePath]);

    if (error) {
      console.error('Error deleting file:', error);
      throw new Error(`Erreur lors de la suppression du fichier: ${error.message}`);
    }
  }

  async downloadFile(fileUrl: string): Promise<Blob> {
    const filePath = this.extractPathFromUrl(fileUrl);

    if (!filePath) {
      throw new Error('URL de fichier invalide');
    }

    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .download(filePath);

    if (error) {
      console.error('Error downloading file:', error);
      throw new Error(`Erreur lors du téléchargement du fichier: ${error.message}`);
    }

    return data;
  }

  private extractPathFromUrl(url: string): string | null {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split(`/storage/v1/object/public/${BUCKET_NAME}/`);
      return pathParts[1] || null;
    } catch {
      return null;
    }
  }

  getFileUrl(filePath: string): string {
    const { data: { publicUrl } } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(filePath);

    return publicUrl;
  }
}

export const storageService = new StorageService();
