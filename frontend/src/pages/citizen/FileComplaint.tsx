import { zodResolver } from '@hookform/resolvers/zod';
import axios from 'axios';
import L from 'leaflet';
import { MapPin, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { useForm } from 'react-hook-form';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { apiClient } from '../../api/client.ts';
import type { ComplaintCategory, ComplaintPriority } from '../../types/index.ts';

const complaintSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters'),
  description: z.string().trim().min(10, 'Description must be at least 10 characters'),
  category: z.enum(['pothole', 'streetlight', 'drainage', 'garbage', 'water', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  address: z.string().trim().min(5, 'Address is required'),
});

type ComplaintFormValues = z.infer<typeof complaintSchema>;

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const PIN_ICON = L.divIcon({
  className: '',
  html: `<div style="width:24px;height:24px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function LocationPicker({
  position,
  onSelect,
}: {
  position: [number, number];
  onSelect: (lat: number, lng: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    map.setView(position, map.getZoom());
  }, [map, position]);

  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });

  return <Marker position={position} icon={PIN_ICON} />;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILES = 5;
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function FileComplaint() {
  const navigate = useNavigate();
  const [coords, setCoords] = useState<[number, number]>([12.9716, 77.5946]); // [lat, lng]
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintSchema),
    defaultValues: {
      category: 'pothole',
      priority: 'medium',
    },
  });

  const addressQuery = watch('address') ?? '';

  useEffect(() => {
    if (addressQuery.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(addressQuery)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as NominatimResult[];
          setSuggestions(data);
        }
      } catch {
        setSuggestions([]);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [addressQuery]);

  const photoPreviews = useMemo(
    () =>
      photos.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [photos],
  );

  useEffect(() => {
    return () => {
      photoPreviews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [photoPreviews]);

  function addFiles(incoming: FileList | null) {
    if (!incoming) {
      return;
    }
    setServerError(null);
    const next: File[] = [...photos];

    for (const file of Array.from(incoming)) {
      if (next.length >= MAX_FILES) {
        setServerError(`Maximum ${MAX_FILES} photos allowed.`);
        break;
      }
      if (!ALLOWED_TYPES.has(file.type)) {
        setServerError(`"${file.name}" must be JPEG, PNG, or WebP.`);
        continue;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setServerError(`"${file.name}" exceeds the 5MB limit.`);
        continue;
      }
      next.push(file);
    }
    setPhotos(next);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  }

  async function onSubmit(values: ComplaintFormValues) {
    setServerError(null);
    const formData = new FormData();
    formData.append('title', values.title);
    formData.append('description', values.description);
    formData.append('category', values.category);
    formData.append('priority', values.priority);
    formData.append('address', values.address);
    formData.append(
      'location',
      JSON.stringify({
        type: 'Point',
        coordinates: [coords[1], coords[0]], // GeoJSON [lng, lat]
      }),
    );
    photos.forEach((file) => formData.append('photos', file));

    try {
      await apiClient.post('/complaints', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      navigate('/my-complaints', { replace: true });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setServerError(
          (err.response?.data as { message?: string } | undefined)?.message ??
            'Failed to submit complaint',
        );
      } else {
        setServerError('An unexpected error occurred');
      }
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">File a Complaint</h1>
        <p className="text-sm text-slate-500">
          Pin the issue on the map and attach up to 5 photos. Your ward will be assigned
          automatically.
        </p>
      </div>

      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-slate-700">
            Title
          </label>
          <input
            id="title"
            type="text"
            {...register('title')}
            placeholder="e.g., Deep pothole near Main Street junction"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              id="category"
              {...register('category')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {(
                [
                  'pothole',
                  'streetlight',
                  'drainage',
                  'garbage',
                  'water',
                  'other',
                ] as ComplaintCategory[]
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="priority" className="block text-sm font-medium text-slate-700">
              Priority
            </label>
            <select
              id="priority"
              {...register('priority')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {(['low', 'medium', 'high', 'critical'] as ComplaintPriority[]).map((p) => (
                <option key={p} value={p}>
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium text-slate-700">
            Description
          </label>
          <textarea
            id="description"
            rows={4}
            {...register('description')}
            placeholder="Describe the issue in detail..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
          )}
        </div>

        <div className="relative">
          <label htmlFor="address" className="block text-sm font-medium text-slate-700">
            Address (search or click map below)
          </label>
          <input
            id="address"
            type="text"
            autoComplete="off"
            {...register('address')}
            placeholder="Start typing an address..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>}

          {suggestions.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {suggestions.map((item) => (
                <li key={item.place_id}>
                  <button
                    type="button"
                    onClick={() => {
                      setValue('address', item.display_name, { shouldValidate: true });
                      setCoords([Number(item.lat), Number(item.lon)]);
                      setSuggestions([]);
                    }}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                    <span>{item.display_name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-slate-700">Pick Location on Map</span>
            <span>
              Lat: {coords[0].toFixed(5)}, Lng: {coords[1].toFixed(5)}
            </span>
          </div>
          <div className="h-64 overflow-hidden rounded-xl border border-slate-300">
            <MapContainer center={coords} zoom={13} className="h-full w-full">
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <LocationPicker position={coords} onSelect={(lat, lng) => setCoords([lat, lng])} />
            </MapContainer>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Photos (optional, max 5, JPEG/PNG/WebP up to 5MB each)
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-1 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50'
            }`}
          >
            <Upload className="h-6 w-6 text-slate-400" />
            <p className="mt-2 text-xs text-slate-600">
              Drag &amp; drop images here, or{' '}
              <label className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700">
                browse
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => addFiles(e.target.files)}
                  className="hidden"
                />
              </label>
            </p>
          </div>

          {photoPreviews.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {photoPreviews.map((item, idx) => (
                <div
                  key={item.url}
                  className="relative overflow-hidden rounded-lg border border-slate-200"
                >
                  <img src={item.url} alt={item.file.name} className="h-24 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove photo"
                    className="absolute right-1 top-1 rounded-full bg-slate-900/70 p-1 text-white hover:bg-slate-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/my-complaints')}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Complaint'}
          </button>
        </div>
      </form>
    </div>
  );
}
