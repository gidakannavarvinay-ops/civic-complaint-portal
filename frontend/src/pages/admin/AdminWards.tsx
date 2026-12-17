import L from 'leaflet';
import 'leaflet-draw';
import { Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet';
import { apiClient } from '../../api/client.ts';

interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

interface WardRow {
  _id: string;
  number: string;
  name: string;
  boundaries?: GeoJsonPolygon;
  officerId?: { _id: string; name: string; email: string } | null;
}

interface OfficerOption {
  _id: string;
  name: string;
  email: string;
}

function PolygonDrawControl({
  initialPolygon,
  onChange,
}: {
  initialPolygon?: GeoJsonPolygon;
  onChange: (polygon: GeoJsonPolygon | undefined) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const drawnItems = new L.FeatureGroup();
    map.addLayer(drawnItems);

    if (initialPolygon?.coordinates?.[0]?.length) {
      const latLngs = initialPolygon.coordinates[0].map(
        ([lng, lat]) => [lat, lng] as [number, number],
      );
      const poly = L.polygon(latLngs, { color: '#2563eb' });
      drawnItems.addLayer(poly);
      map.fitBounds(poly.getBounds());
    }

    const DrawControl = (L.Control as unknown as { Draw: new (opts: unknown) => L.Control }).Draw;
    const drawControl = new DrawControl({
      edit: { featureGroup: drawnItems },
      draw: {
        polygon: true,
        polyline: false,
        rectangle: false,
        circle: false,
        circlemarker: false,
        marker: false,
      },
    });
    map.addControl(drawControl);

    function syncPolygon() {
      const layers = drawnItems.getLayers();
      if (layers.length === 0) {
        onChange(undefined);
        return;
      }
      const layer = layers[0] as L.Polygon;
      const latLngs = (layer.getLatLngs()[0] as L.LatLng[]) ?? [];
      if (latLngs.length < 3) {
        onChange(undefined);
        return;
      }
      const ring = latLngs.map((pt) => [pt.lng, pt.lat]);
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
        ring.push([first[0], first[1]]);
      }
      onChange({ type: 'Polygon', coordinates: [ring] });
    }

    map.on('draw:created', (e: unknown) => {
      drawnItems.clearLayers();
      const created = e as { layer: L.Layer };
      drawnItems.addLayer(created.layer);
      syncPolygon();
    });
    map.on('draw:edited', syncPolygon);
    map.on('draw:deleted', syncPolygon);

    return () => {
      map.off('draw:created');
      map.off('draw:edited');
      map.off('draw:deleted');
      map.removeControl(drawControl);
      map.removeLayer(drawnItems);
    };
  }, [map, initialPolygon, onChange]);

  return null;
}

export function AdminWards() {
  const [wards, setWards] = useState<WardRow[]>([]);
  const [officers, setOfficers] = useState<OfficerOption[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [officerId, setOfficerId] = useState('');
  const [boundaries, setBoundaries] = useState<GeoJsonPolygon | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [wardsRes, officersRes] = await Promise.all([
        apiClient.get<{ wards: WardRow[] }>('/wards'),
        apiClient.get<{ users: OfficerOption[] }>('/admin/users?role=ward_officer&limit=100'),
      ]);
      setWards(wardsRes.data.wards);
      setOfficers(officersRes.data.users);
    } catch {
      setError('Failed to load wards or officers.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function resetForm() {
    setEditingId(null);
    setNumber('');
    setName('');
    setOfficerId('');
    setBoundaries(undefined);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        number,
        name,
        officerId: officerId || null,
        boundaries,
      };
      if (editingId) {
        await apiClient.put(`/wards/${editingId}`, payload);
      } else {
        await apiClient.post('/wards', { ...payload, officerId: officerId || undefined });
      }
      resetForm();
      await loadData();
    } catch {
      setError('Failed to save ward.');
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await apiClient.delete(`/wards/${id}`);
      await loadData();
    } catch {
      setError('Failed to delete ward.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Ward Management</h1>
        <p className="text-sm text-slate-500">
          Create, edit, or delete wards and draw GeoJSON Polygon boundaries with Leaflet.draw.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">
            {editingId ? 'Edit Ward' : 'Create Ward'}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Ward Number</label>
              <input
                type="text"
                required
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="W-01"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Ward Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Central Ward"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Assigned Officer</label>
            <select
              value={officerId}
              onChange={(e) => setOfficerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {officers.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.name} ({o.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="mb-1 text-xs font-medium text-slate-700">
              Boundary Polygon ({boundaries ? 'Defined' : 'Draw on map'})
            </p>
            <div className="h-72 overflow-hidden rounded-xl border border-slate-300">
              <MapContainer center={[12.9716, 77.5946]} zoom={12} className="h-full w-full">
                <TileLayer
                  attribution="&copy; OpenStreetMap contributors"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <PolygonDrawControl initialPolygon={boundaries} onChange={setBoundaries} />
                {wards.map((w) =>
                  w.boundaries?.coordinates?.length && w._id !== editingId ? (
                    <Polygon
                      key={w._id}
                      positions={w.boundaries.coordinates.map((ring) =>
                        ring.map(([lng, lat]) => [lat, lng] as [number, number]),
                      )}
                      pathOptions={{ color: '#64748b', weight: 1, fillOpacity: 0.08 }}
                    />
                  ) : null,
                )}
              </MapContainer>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {editingId ? 'Save Ward' : 'Create Ward'}
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Ward</th>
                <th className="px-5 py-3.5">Officer</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {wards.map((w) => (
                <tr key={w._id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-900">
                      {w.number} — {w.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {w.boundaries ? 'Boundary set' : 'No boundary'}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {w.officerId?.name ?? 'Unassigned'}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(w._id);
                          setNumber(w.number);
                          setName(w.name);
                          setOfficerId(w.officerId?._id ?? '');
                          setBoundaries(w.boundaries);
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(w._id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
