'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { compressImage, unreadableImage } from '../utils/imageCompressor';
import { isProductImageFile, MAX_PRODUCT_IMAGES } from '../utils/productMedia';

interface MediaSlot {
  id: string;
  url: string;
  file?: File;
}

export function useProductMedia(initialImages: string[] = []) {
  const [slots, setSlots] = useState<MediaSlot[]>(() =>
    initialImages.map((url, idx) => ({
      id: `init-${idx}-${url.slice(-10)}`,
      url,
    }))
  );
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [mediaMessage, setMediaMessage] = useState('');
  const busyRef = useRef(false);
  const countRef = useRef(initialImages.length);
  const generationRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    for (const url of previews.current) {
      if (!slots.some((slot) => slot.url === url)) {
        URL.revokeObjectURL(url);
        previews.current.delete(url);
      }
    }
  }, [slots]);

  useEffect(() => {
    const urls = previews.current;
    return () => {
      generationRef.current += 1;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  // تحديث الخانات عند تحميل صور جديدة من قاعدة البيانات
  const setImages = useCallback((urls: string[]) => {
    generationRef.current += 1;
    countRef.current = urls.length;
    setSlots(
      urls.map((url, idx) => ({
        id: `db-${idx}-${url.slice(-10)}`,
        url,
      }))
    );
  }, []);

  const handleFilesSelected = useCallback(
    async (eventOrFiles: React.ChangeEvent<HTMLInputElement> | FileList | File[]) => {
      let fileList: File[] = [];
      if ('target' in eventOrFiles) {
        if (eventOrFiles.target.files) {
          fileList = Array.from(eventOrFiles.target.files);
        }
        eventOrFiles.target.value = '';
      } else {
        fileList = Array.from(eventOrFiles);
      }
      if (fileList.length === 0) return;

      if (busyRef.current) {
        setMediaMessage('انتظر حتى ينتهي تجهيز الصور ثم حاول مجدداً.');
        return;
      }
      const valid = fileList.filter(isProductImageFile);
      const available = Math.max(0, MAX_PRODUCT_IMAGES - countRef.current);
      const accepted = valid.slice(0, available);
      const rejected = fileList.length - accepted.length;
      if (!accepted.length) {
        setMediaMessage(available === 0 ? 'اكتمل الحد الأقصى: ٥ صور.' : 'لم تُقبل الصور. اختر JPG أو PNG أو WebP بحجم لا يتجاوز ١٠ ميغابايت.');
        return;
      }
      busyRef.current = true;
      const generation = generationRef.current;
      setMediaMessage('جارٍ تجهيز الصور على الجهاز. يبدأ الرفع عند حفظ المنتج.');
      setIsUploadingImages(true);
      try {
        // Decode one photo at a time to limit memory use on phones.
        const files: File[] = [];
        for (const file of accepted) {
          if (generation !== generationRef.current) break;
          const compressed = await compressImage(file).catch(() => null);
          if (compressed) files.push(compressed);
        }
        if (generation !== generationRef.current) {
          setMediaMessage('تغيرت صور المنتج أثناء التجهيز. يرجى اختيار الصور مجدداً.');
          return;
        }
        const newSlots = files.map((file) => {
          const url = URL.createObjectURL(file);
          previews.current.add(url);
          return { id: url, url, file };
        });
        countRef.current += newSlots.length;
        setSlots((prev) => [...prev, ...newSlots]);
        const messages = [newSlots.length ? 'تم تجهيز ' + newSlots.length + ' من الصور. يبدأ الرفع عند حفظ المنتج.' : 'لم تُضف صور.'];
        if (rejected && valid.length < fileList.length) messages.push('اختر JPG أو PNG أو WebP بحجم لا يتجاوز ١٠ ميغابايت لكل صورة.');
        if (valid.length > available) messages.push('الحد الأقصى ٥ صور للمنتج.');
        if (files.length < accepted.length) messages.push(unreadableImage);
        setMediaMessage(messages.join(' '));
      } finally {
        busyRef.current = false;
        setIsUploadingImages(false);
      }

    },
    []
  );

  const handleRemoveImage = useCallback((index: number) => {
    if (index < 0 || index >= countRef.current) return;
    countRef.current -= 1;
    setSlots((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // إزاحة صورة من موضع إلى موضع آخر مع الحفاظ التام على تزامن الملفات الخام
  const handleMoveImage = useCallback((fromIndex: number, toIndex: number) => {
    setSlots((prev) => {
      if (
        fromIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex < 0 ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  }, []);

  // نقل صورة إلى المركز الأول بنقرة واحدة لتصبح الغلاف الرئيسي
  const handleSetCoverImage = useCallback((index: number) => {
    setSlots((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(index, 1);
      updated.unshift(moved);
      return updated;
    });
  }, []);

  // اشتقاق مصفوفة الروابط للمعاينة ومصفوفة الملفات للرفع للسيرفر بتزامن مثالي
  const images = slots.map((s) => s.url);
  const imageFiles = slots.filter((s) => s.file !== undefined).map((s) => s.file!);

  return {
    images,
    setImages,
    imageFiles,
    isUploadingImages,
    mediaMessage,
    fileInputRef,
    handleFilesSelected,
    handleRemoveImage,
    handleMoveImage,
    handleSetCoverImage,
  };
}
