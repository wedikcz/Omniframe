import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { type AssetCategory } from '../lib/studioLogic';
import { useStudioStore } from '../stores/useStudioStore';

export function ProductionBiblePanel() {
  const { productionAssets, addProductionAsset, removeProductionAsset } =
    useStudioStore();

  const [category, setCategory] = useState<AssetCategory>('character');
  const [tag, setTag] = useState('@Hero');
  const [name, setName] = useState('');
  const [descriptor, setDescriptor] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);

  function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!tag.trim() || !descriptor.trim()) return;
    addProductionAsset({
      tag,
      name: name || tag.replace(/^@/, ''),
      category,
      descriptor,
      imageDataUrl,
    });
    setTag('@NewAsset');
    setName('');
    setDescriptor('');
    setImageDataUrl(undefined);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-800 bg-[#12161B] p-5 space-y-2">
        <h2 className="font-display text-base font-semibold text-zinc-100">
          Production Bible — Cast, Products &amp; Locations
        </h2>
        <p className="text-xs leading-relaxed text-zinc-400">
          Tag any character, product, or environment with an <code className="font-mono text-emerald-400">@mention</code>.
          Both the AI Director and OmniEngine automatically inject reference images
          and visual descriptors into every matching scene payload.
        </p>
      </div>

      {/* Existing Assets Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {productionAssets.map((asset) => (
          <article
            key={asset.id}
            className="flex gap-4 rounded-xl border border-zinc-800 bg-[#12161B] p-4"
          >
            <img
              src={asset.imageDataUrl}
              alt={asset.name}
              className="h-20 w-28 shrink-0 rounded-lg border border-zinc-800 object-cover bg-[#0B0D10]"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-emerald-400">
                      {asset.tag}
                    </span>
                    <span className="text-zinc-500">·</span>
                    <span className="capitalize text-zinc-400">{asset.category}</span>
                  </div>
                  <h3 className="truncate text-sm font-semibold text-zinc-100">
                    {asset.name}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label={`Remove asset ${asset.tag}`}
                  onClick={() => removeProductionAsset(asset.id)}
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                {asset.descriptor}
              </p>
            </div>
          </article>
        ))}
      </div>

      {/* Add New Reference Asset Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-zinc-800 bg-[#12161B] p-5 space-y-4"
      >
        <h3 className="font-display text-sm font-semibold text-zinc-100">
          Register Reference Asset
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="asset-category"
              className="mb-1 block text-xs font-medium text-zinc-400"
            >
              Category
            </label>
            <select
              id="asset-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as AssetCategory)}
              className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="character">Character</option>
              <option value="product">Product</option>
              <option value="location">Location</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="asset-tag"
              className="mb-1 block text-xs font-medium text-zinc-400"
            >
              @Mention Tag
            </label>
            <input
              id="asset-tag"
              type="text"
              required
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="@Captain"
              className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 font-mono text-xs text-emerald-400 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="asset-name"
              className="mb-1 block text-xs font-medium text-zinc-400"
            >
              Display Name
            </label>
            <input
              id="asset-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Henrik Solberg"
              className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="asset-descriptor"
            className="mb-1 block text-xs font-medium text-zinc-400"
          >
            Visual Consistency Descriptor (Injected into OmniEngine Prompt Conditioning)
          </label>
          <textarea
            id="asset-descriptor"
            rows={2}
            required
            value={descriptor}
            onChange={(e) => setDescriptor(e.target.value)}
            placeholder="Describe wardrobe, materials, facial features, or architectural style..."
            className="w-full rounded-lg border border-zinc-800 bg-[#0B0D10] p-2.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{imageDataUrl ? 'Reference Image Loaded' : 'Upload Reference Image'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="sr-only"
            />
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add to Production Bible
          </button>
        </div>
      </form>
    </div>
  );
}
