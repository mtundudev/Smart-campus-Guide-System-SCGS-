"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  me, getStoredToken, setToken, listUsers, deleteUser,
  listBuildings, createBuilding, deleteBuilding,
  listFloors, createFloor, deleteFloor,
  listRooms, createRoom, deleteRoom,
  listLocations, createLocation, deleteLocation,
  listRoutes, createRoute, deleteRoute,
  type User, type BackendBuilding, type BackendFloor, type BackendRoom, type BackendLocation, type BackendRoute
} from "@/lib/api";

type Tab = "buildings" | "floors" | "rooms" | "locations" | "routes" | "users";

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("buildings");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [buildings, setBuildings] = useState<BackendBuilding[]>([]);
  const [floors, setFloors] = useState<BackendFloor[]>([]);
  const [rooms, setRooms] = useState<BackendRoom[]>([]);
  const [locations, setLocations] = useState<BackendLocation[]>([]);
  const [routes, setRoutes] = useState<BackendRoute[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  const [bForm, setBForm] = useState({ building_name: "", building_code: "", description: "" });
  const [fForm, setFForm] = useState({ floor_name: "", building_id: "" });
  const [rForm, setRForm] = useState({ room_name: "", room_number: "", room_type: "", capacity: "", floor_id: "" });
  const [lForm, setLForm] = useState({ room_id: "", latitude: "", longitude: "", is_accessible: true, indoor: true });
  const [routeForm, setRouteForm] = useState({ start_location_id: "", end_location_id: "", distance: "", estimated_time: "" });

  async function loadAll() {
    const [b, f, r, l, rt, u] = await Promise.all([listBuildings(), listFloors(), listRooms(), listLocations(), listRoutes(), listUsers()]);
    setBuildings(b); setFloors(f); setRooms(r); setLocations(l); setRoutes(rt); setUsers(u);
  }

  useEffect(() => {
    (async () => {
      try {
        if (!getStoredToken()) { router.replace("/login"); return; }
        const u = await me();
        if (u.role !== "ADMIN") { router.replace("/map"); return; }
        setUser(u);
        await loadAll();
      } catch (e) {
        setToken(null);
        router.replace("/login");
      } finally { setLoading(false); }
    })();
  }, [router]);

  function msg(m: string) { setNotice(m); setError(null); setTimeout(() => setNotice(null), 2500); }
  function err(m: unknown) { setError(m instanceof Error ? m.message : "Something went wrong"); setNotice(null); }

  async function run(fn: () => Promise<void>) {
    try { await fn(); } catch (e) { err(e); }
  }

  const locationLabel = (l: BackendLocation) => {
    const room = l.room; const b = room?.floor?.building;
    return `#${l.id} ${room?.room_name || "Room"}${b ? ` (${b.building_name})` : ""}`;
  };

  if (loading) return <main className="min-h-screen bg-brand-bg p-6 text-slate-600">Loading admin...</main>;

  return (
    <main className="min-h-screen bg-brand-bg text-brand-ink">
      <div className="mx-auto max-w-7xl p-4 md:p-6">
        <div className="mb-4 flex flex-col gap-3 rounded-3xl bg-[#0B2545] p-5 text-white shadow-float md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">SMART MUST Campus Location</p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-white">Admin Dashboard</h1>
            <p className="text-xs text-slate-300">Logged in as {user?.full_name} ({user?.email})</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/map" className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">Ramani</Link>
            <button onClick={() => { setToken(null); router.push("/login"); }} className="rounded-xl bg-[#F59E0B] px-4 py-2 text-sm font-bold text-[#0B2545] hover:brightness-105">Logout</button>
          </div>
        </div>

        {(error || notice) && (
          <div className={`mb-4 rounded-xl px-4 py-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{error || notice}</div>
        )}

        <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
          {(["buildings","floors","rooms","locations","routes","users"] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`flex-none rounded-full px-4 py-2 text-sm font-bold capitalize shadow-card transition ${tab===t?"bg-[#1D6FD8] text-white":"bg-white border border-slate-200 text-[#0B2545] hover:bg-slate-50"}`}>{t}</button>
          ))}
        </div>

        {tab === "buildings" && (
          <Section title="Buildings" subtitle="Majengo ya MUST">
            <form className="grid gap-2 md:grid-cols-4" onSubmit={(e)=>{e.preventDefault(); run(async()=>{ await createBuilding(bForm); setBForm({building_name:"",building_code:"",description:""}); await loadAll(); msg("Building created");});}}>
              <Input placeholder="Building name" value={bForm.building_name} onChange={(v)=>setBForm({...bForm,building_name:v})} />
              <Input placeholder="Code (e.g. ADM)" value={bForm.building_code} onChange={(v)=>setBForm({...bForm,building_code:v})} />
              <Input placeholder="Description" value={bForm.description} onChange={(v)=>setBForm({...bForm,description:v})} />
              <Btn>Create</Btn>
            </form>
            <Table headers={["ID","Name","Code","Description","Action"]} rows={buildings.map(b=>[
              b.id, b.building_name, b.building_code, b.description,
              <Danger key={b.id} onClick={()=>run(async()=>{ await deleteBuilding(b.id); await loadAll(); msg("Deleted"); })}>Delete</Danger>
            ])} />
          </Section>
        )}

        {tab === "floors" && (
          <Section title="Floors" subtitle="Ghorofa kwa kila jengo">
            <form className="grid gap-2 md:grid-cols-4" onSubmit={(e)=>{e.preventDefault(); run(async()=>{ await createFloor({floor_name:fForm.floor_name, building_id:Number(fForm.building_id)}); setFForm({floor_name:"",building_id:""}); await loadAll(); msg("Floor created");});}}>
              <Input placeholder="Floor name" value={fForm.floor_name} onChange={(v)=>setFForm({...fForm,floor_name:v})} />
              <select className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={fForm.building_id} onChange={(e)=>setFForm({...fForm,building_id:e.target.value})} required>
                <option value="">Select building</option>
                {buildings.map(b=><option key={b.id} value={b.id}>{b.building_name}</option>)}
              </select>
              <div className="md:col-span-1" />
              <Btn>Create</Btn>
            </form>
            <Table headers={["ID","Floor","No.","Building","Action"]} rows={floors.map(f=>[
              f.id, f.floor_name, f.floor_number, f.building?.building_name || f.building_id,
              <Danger key={f.id} onClick={()=>run(async()=>{ await deleteFloor(f.id); await loadAll(); msg("Deleted"); })}>Delete</Danger>
            ])} />
          </Section>
        )}

        {tab === "rooms" && (
          <Section title="Rooms" subtitle="Vyumba/maeneo ndani ya majengo">
            <form className="grid gap-2 md:grid-cols-6" onSubmit={(e)=>{e.preventDefault(); run(async()=>{ await createRoom({room_name:rForm.room_name, room_number:Number(rForm.room_number), room_type:rForm.room_type, capacity:Number(rForm.capacity), floor_id:rForm.floor_id?Number(rForm.floor_id):null}); setRForm({room_name:"",room_number:"",room_type:"",capacity:"",floor_id:""}); await loadAll(); msg("Room created");});}}>
              <Input placeholder="Room name" value={rForm.room_name} onChange={(v)=>setRForm({...rForm,room_name:v})} />
              <Input placeholder="Room number" value={rForm.room_number} onChange={(v)=>setRForm({...rForm,room_number:v})} />
              <Input placeholder="Type (office/lab/class)" value={rForm.room_type} onChange={(v)=>setRForm({...rForm,room_type:v})} />
              <Input placeholder="Capacity" value={rForm.capacity} onChange={(v)=>setRForm({...rForm,capacity:v})} />
              <select className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={rForm.floor_id} onChange={(e)=>setRForm({...rForm,floor_id:e.target.value})}>
                <option value="">Floor (optional)</option>
                {floors.map(f=><option key={f.id} value={f.id}>#{f.id} {f.floor_name} ({f.building?.building_name || f.building_id})</option>)}
              </select>
              <Btn>Create</Btn>
            </form>
            <Table headers={["ID","Name","No.","Type","Cap.","Floor","Action"]} rows={rooms.map(rm=>[
              rm.id, rm.room_name, rm.room_number, rm.room_type, rm.capacity, rm.floor?.floor_name || rm.floor_id || "-",
              <Danger key={rm.id} onClick={()=>run(async()=>{ await deleteRoom(rm.id); await loadAll(); msg("Deleted"); })}>Delete</Danger>
            ])} />
          </Section>
        )}

        {tab === "locations" && (
          <Section title="Locations" subtitle="GPS points (zinazotumika kwenye map/navigation)">
            <form className="grid gap-2 md:grid-cols-6" onSubmit={(e)=>{e.preventDefault(); run(async()=>{ await createLocation({room_id:Number(lForm.room_id), latitude:Number(lForm.latitude), longitude:Number(lForm.longitude), is_accessible:lForm.is_accessible, indoor:lForm.indoor}); setLForm({room_id:"",latitude:"",longitude:"",is_accessible:true,indoor:true}); await loadAll(); msg("Location created");});}}>
              <select className="h-10 rounded-lg border border-slate-200 px-3 text-sm md:col-span-2" value={lForm.room_id} onChange={(e)=>setLForm({...lForm,room_id:e.target.value})} required>
                <option value="">Select room</option>
                {rooms.map(rm=><option key={rm.id} value={rm.id}>#{rm.id} {rm.room_name}</option>)}
              </select>
              <Input placeholder="Latitude" value={lForm.latitude} onChange={(v)=>setLForm({...lForm,latitude:v})} />
              <Input placeholder="Longitude" value={lForm.longitude} onChange={(v)=>setLForm({...lForm,longitude:v})} />
              <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={lForm.indoor} onChange={(e)=>setLForm({...lForm,indoor:e.target.checked})} /> Indoor</label>
              <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={lForm.is_accessible} onChange={(e)=>setLForm({...lForm,is_accessible:e.target.checked})} /> Accessible</label>
              <div className="md:col-span-5" />
              <Btn>Create</Btn>
            </form>
            <Table headers={["ID","Room","Building","Lat","Lng","Flags","Action"]} rows={locations.map(l=>[
              l.id, l.room?.room_name || l.room_id, l.room?.floor?.building?.building_name || "-", l.latitude, l.longitude,
              `${l.indoor?"Indoor":"Outdoor"}${l.is_accessible?", Accessible":""}`,
              <Danger key={l.id} onClick={()=>run(async()=>{ await deleteLocation(l.id); await loadAll(); msg("Deleted"); })}>Delete</Danger>
            ])} />
          </Section>
        )}

        {tab === "routes" && (
          <Section title="Routes" subtitle="Njia kati ya locations (kwa navigation)">
            <form className="grid gap-2 md:grid-cols-5" onSubmit={(e)=>{e.preventDefault(); run(async()=>{ await createRoute({start_location_id:Number(routeForm.start_location_id), end_location_id:Number(routeForm.end_location_id), distance:Number(routeForm.distance), estimated_time:Number(routeForm.estimated_time)}); setRouteForm({start_location_id:"",end_location_id:"",distance:"",estimated_time:""}); await loadAll(); msg("Route created");});}}>
              <select className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={routeForm.start_location_id} onChange={(e)=>setRouteForm({...routeForm,start_location_id:e.target.value})} required>
                <option value="">Start location</option>
                {locations.map(l=><option key={l.id} value={l.id}>{locationLabel(l)}</option>)}
              </select>
              <select className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={routeForm.end_location_id} onChange={(e)=>setRouteForm({...routeForm,end_location_id:e.target.value})} required>
                <option value="">End location</option>
                {locations.map(l=><option key={l.id} value={l.id}>{locationLabel(l)}</option>)}
              </select>
              <Input placeholder="Distance (m)" value={routeForm.distance} onChange={(v)=>setRouteForm({...routeForm,distance:v})} />
              <Input placeholder="Time (sec)" value={routeForm.estimated_time} onChange={(v)=>setRouteForm({...routeForm,estimated_time:v})} />
              <Btn>Create</Btn>
            </form>
            <Table headers={["ID","From","To","Distance","Time(s)","Action"]} rows={routes.map(rt=>[
              rt.id, rt.start_location?.room?.room_name || rt.start_location_id, rt.end_location?.room?.room_name || rt.end_location_id, rt.distance, rt.estimated_time,
              <Danger key={rt.id} onClick={()=>run(async()=>{ await deleteRoute(rt.id); await loadAll(); msg("Deleted"); })}>Delete</Danger>
            ])} />
          </Section>
        )}

        {tab === "users" && (
          <Section title="Users" subtitle="Akaunti za mfumo">
            <Table headers={["ID","Name","Email","Role","Active","Action"]} rows={users.map(u=>[
              u.id, u.full_name, u.email, u.role, u.is_active ? "Yes":"No",
              <Danger key={u.id} onClick={()=>run(async()=>{ await deleteUser(u.id); await loadAll(); msg("User deleted"); })}>Delete</Danger>
            ])} />
          </Section>
        )}
      </div>
    </main>
  );
}

function Section({title, subtitle, children}:{title:string; subtitle:string; children:React.ReactNode}) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
    <h2 className="font-heading text-xl font-bold text-brand-primary">{title}</h2>
    <p className="mb-4 text-sm text-slate-600">{subtitle}</p>
    <div className="space-y-4">{children}</div>
  </section>;
}
function Input({placeholder,value,onChange}:{placeholder:string;value:string;onChange:(v:string)=>void}) {
  return <input className="h-10 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-sky-300 focus:ring-4 focus:ring-sky-100" placeholder={placeholder} value={value} onChange={(e)=>onChange(e.target.value)} required />;
}
function Btn({children}:{children:React.ReactNode}) {
  return <button className="h-10 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:opacity-95">{children}</button>;
}
function Danger({children,onClick}:{children:React.ReactNode; onClick:()=>void}) {
  return <button onClick={onClick} className="rounded-md border border-red-200 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">{children}</button>;
}
function Table({headers, rows}:{headers:string[]; rows:(React.ReactNode[])[]}) {
  return <div className="overflow-auto rounded-xl border border-slate-200">
    <table className="min-w-full text-left text-sm">
      <thead className="bg-slate-50 text-slate-600"><tr>{headers.map(h=><th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
      <tbody>
        {rows.length===0 ? <tr><td className="px-3 py-4 text-slate-500" colSpan={headers.length}>No data yet.</td></tr> :
          rows.map((row,i)=><tr key={i} className="border-t border-slate-100">{row.map((cell,j)=><td key={j} className="px-3 py-2 align-top text-slate-700">{cell as any}</td>)}</tr>)}
      </tbody>
    </table>
  </div>;
}
