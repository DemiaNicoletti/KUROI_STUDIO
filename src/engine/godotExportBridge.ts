import * as THREE from 'three';
import type { AnimFrameMeta, CutoutRigState, Pose3DKeyframe } from '../types/studio';
import type { Articulated3DRig } from './rig3dSolver';
import {
  buildFantasyGameAnimationClips,
  buildThreeAnimationClipFromGLBKeyframes,
  buildThreeAnimationClipFromKeyframes,
  type MorphTargetEntry,
} from './rig3dSolver';
import { exportObjectToGLB, type ModularSlotId } from './sculpt3dEngine';
import type { VFX3DItem } from './vfx3dEngine';

export interface GodotSlotDefinition {
  id: ModularSlotId;
  label: string;
  category: 'base' | 'aparencia' | 'equipamento';
  esconde: ModularSlotId[];
  defaultBone: string;
  cores: ('p1' | 'p2')[];
}

/**
 * Contrato unificado de Slots Modulares compatível com ARQUITETURA_PERSONAGEM + Kuroi SkinnedMesh
 */
export const GODOT_MODULAR_SLOTS: GodotSlotDefinition[] = [
  { id: 'corpo', label: 'corpo (Base Única)', category: 'base', esconde: [], defaultBone: 'mixamorig_Hips', cores: ['p1'] },
  { id: 'intima', label: 'intima (Base)', category: 'base', esconde: [], defaultBone: 'mixamorig_Hips', cores: ['p1', 'p2'] },
  { id: 'orelhas', label: 'orelhas (Aparência)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1'] },
  { id: 'olhos', label: 'olhos (Rosto)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1', 'p2'] },
  { id: 'sobrancelhas', label: 'sobrancelhas (Rosto)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1'] },
  { id: 'boca', label: 'boca (Rosto)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1'] },
  { id: 'cabelo_topo', label: 'cabelo_topo (Aparência)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1', 'p2'] },
  { id: 'franja', label: 'franja (Aparência)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1', 'p2'] },
  { id: 'cabelo_tras', label: 'cabelo_tras (Aparência)', category: 'aparencia', esconde: [], defaultBone: 'mixamorig_Head', cores: ['p1', 'p2'] },
  { id: 'cabeca', label: 'cabeca (Elmo / Chapéu)', category: 'equipamento', esconde: ['cabelo_topo', 'franja'], defaultBone: 'mixamorig_Head', cores: ['p1', 'p2'] },
  { id: 'torso', label: 'torso (Túnica / Peito)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_Spine2', cores: ['p1', 'p2'] },
  { id: 'pernas', label: 'pernas (Calça / Grevas)', category: 'equipamento', esconde: ['intima'], defaultBone: 'mixamorig_Hips', cores: ['p1', 'p2'] },
  { id: 'botas', label: 'botas (Botas / Pés)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_LeftFoot', cores: ['p1', 'p2'] },
  { id: 'luvas', label: 'luvas (Luvas / Mãos)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_RightHand', cores: ['p1', 'p2'] },
  { id: 'capa', label: 'capa (Capa / Ombros)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_Spine2', cores: ['p1', 'p2'] },
  { id: 'arma', label: 'arma (Mão / Espada / Arco)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_LeftHand', cores: ['p1', 'p2'] },
  { id: 'costas', label: 'costas (Aljava / Mochila)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_Spine2', cores: ['p1', 'p2'] },
  { id: 'generico', label: 'generico (Livre)', category: 'equipamento', esconde: [], defaultBone: 'mixamorig_Hips', cores: ['p1', 'p2'] },
];

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface Godot3DExportOptions {
  rig: Articulated3DRig;
  targetObject: THREE.Object3D;
  keyframes: Pose3DKeyframe[];
  fps: number;
  boundSlots: { id: string; label: string; slot: ModularSlotId; visible: boolean }[];
  sculptParts: { id: string; label: string; slot: ModularSlotId }[];
  glbBones?: { name: string; bone: THREE.Bone }[];
  frameRange?: { enabled: boolean; start: number; end: number };
  extraClips?: {
    name: string;
    keyframes: Pose3DKeyframe[];
    fps: number;
    frameRange?: { enabled: boolean; start: number; end: number };
  }[];
  customSlots?: string[];
  includeFantasyCycles?: boolean;
  morphTargets?: MorphTargetEntry[];
  toonMode: boolean;
  outlineEnabled: boolean;
  outlineWidth?: number;
  outlineColor?: string;
}

export async function exportGodot3DPackage(opts: Godot3DExportOptions): Promise<void> {
  const animations: THREE.AnimationClip[] = [];
  const activeRange = opts.frameRange?.enabled
    ? { start: opts.frameRange.start, end: opts.frameRange.end }
    : undefined;
  const usingGlbRig = Boolean(opts.glbBones && opts.glbBones.length > 0);

  if (opts.includeFantasyCycles && !usingGlbRig) {
    animations.push(...buildFantasyGameAnimationClips(opts.rig, opts.fps));
  }

  if (opts.extraClips && opts.extraClips.length > 0) {
    opts.extraClips.forEach((ec, idx) => {
      const r = ec.frameRange?.enabled
        ? { start: ec.frameRange.start, end: ec.frameRange.end }
        : undefined;
      const safeName = ec.name.trim() || `Anim_${idx + 1}`;
      const built = usingGlbRig
        ? buildThreeAnimationClipFromGLBKeyframes(
            opts.glbBones!,
            ec.keyframes,
            ec.fps,
            safeName,
            opts.morphTargets,
            r
          )
        : buildThreeAnimationClipFromKeyframes(
            opts.rig,
            ec.keyframes,
            ec.fps,
            safeName,
            opts.morphTargets,
            r
          );
      if (built) animations.push(built);
    });
  } else {
    const customClip = usingGlbRig
      ? buildThreeAnimationClipFromGLBKeyframes(
          opts.glbBones!,
          opts.keyframes,
          opts.fps,
          'Kuroi_GLB',
          opts.morphTargets,
          activeRange
        )
      : buildThreeAnimationClipFromKeyframes(
          opts.rig,
          opts.keyframes,
          opts.fps,
          opts.includeFantasyCycles ? 'custom' : `Kuroi_${opts.rig.archetype}`,
          opts.morphTargets,
          activeRange
        );
    if (customClip) {
      animations.push(customClip);
    }
  }

  // 1) Binary .GLB (with Skeleton bones, SkinnedMeshes & embedded AnimationClips)
  await exportObjectToGLB(
    opts.targetObject,
    'kuroi_personagem_3d.glb',
    animations.length > 0 ? animations : undefined
  );

  // 2) Manifest JSON matching ARQUITETURA_PERSONAGEM + expandable custom slots & bones
  const allSlots: GodotSlotDefinition[] = [...GODOT_MODULAR_SLOTS];
  (opts.customSlots || []).forEach((cid) => {
    if (!allSlots.some((s) => s.id === cid)) {
      allSlots.push({
        id: cid,
        label: `${cid} (Custom)`,
        category: 'equipamento',
        esconde: [],
        defaultBone: 'mixamorig_Spine2',
        cores: ['p1', 'p2'],
      });
    }
  });

  const escondeMap: Record<string, string[]> = {};
  allSlots.forEach((s) => {
    if (s.esconde.length > 0) escondeMap[s.id] = s.esconde;
  });

  const exportedKeyframes = activeRange
    ? opts.keyframes.filter((k) => k.frame >= activeRange.start && k.frame <= activeRange.end)
    : opts.keyframes;

  const manifest = {
    formato: 'kuroi_godot_3d_v2',
    geradoEm: new Date().toISOString(),
    esqueleto: {
      arquetipo: usingGlbRig ? 'glb_universal' : opts.rig.archetype,
      coordenadas: '+Y cima, +Z frente, YXZ',
      totalOssos: usingGlbRig ? opts.glbBones!.length : opts.rig.jointList.length,
      ossos: usingGlbRig
        ? opts.glbBones!.map((b) => ({
            id: b.name,
            nomeMixamo: b.bone.name || b.name,
            label: b.name,
            extra: false,
            pai: b.bone.parent && (b.bone.parent as any).isBone ? b.bone.parent.name : null,
          }))
        : opts.rig.jointList.map((j) => ({
            id: j.id,
            nomeMixamo: j.exportName,
            label: j.label,
            extra: Boolean(j.isCustom),
            pai: j.parentId || null,
          })),
    },
    contratoModular: {
      pastaPecasAutoDescoberta: 'res://assets/kuroi/pecas/',
      slotsDisponiveis: allSlots.map((s) => ({
        slot: s.id,
        categoria: s.category,
        ossoPadrao: s.defaultBone,
        esconde: s.esconde,
        cores: s.cores,
      })),
      pecasAtuais:
        opts.boundSlots.length > 0
          ? opts.boundSlots.map((b) => ({
              id: b.id,
              nome: b.label,
              slot: b.slot,
              skinned: true,
              visivel: b.visible,
              arquivoSugerido: `res://assets/kuroi/pecas/parte_${b.slot}.glb`,
              esconde: escondeMap[b.slot] || [],
            }))
          : opts.sculptParts.map((p) => ({
              id: p.id,
              nome: p.label,
              slot: p.slot,
              skinned: false,
              visivel: true,
              arquivoSugerido: `res://assets/kuroi/pecas/peca_${p.slot}_origem.glb`,
              esconde: escondeMap[p.slot] || [],
            })),
    },
    animacoes: {
      clipesEmbutidos: animations.map((a) => a.name),
      fps: opts.fps,
      keyframes: exportedKeyframes.length,
      trechoSelecionado: activeRange || null,
      estadosPadrao: ['idle', 'correr', 'mirar', 'disparo', 'esquiva', 'dano', 'morte', 'coletar'],
    },
    visual: {
      celShading: opts.toonMode,
      bordaEscuraJogo: opts.outlineEnabled,
      espessuraBorda: opts.outlineEnabled ? (opts.outlineWidth ?? 0.012) : 0,
      corBorda: opts.outlineColor ?? '#0e091a',
    },
  };

  downloadTextFile(
    'kuroi_godot_3d.json',
    JSON.stringify(manifest, null, 2),
    'application/json'
  );

  // 3) Ready-to-use Godot 4 GDScript bridge (auto-discovers .GLB parts & mirrors Fantasy Boneco API)
  const gdScript = `extends Node3D
class_name KuroiModular3D

## Bridge gerado pelo Kuroi Studio para Godot 4 (compatível com Fantasy e projetos novos).
## 1. Coloque "kuroi_personagem_3d.glb" e "kuroi_godot_3d.json" em res://assets/kuroi/
## 2. Coloque peças avulsas (.glb) em res://assets/kuroi/pecas/<parte_id>.glb (ou parte_<slot>.glb)
## 3. O jogo encontra Skeleton3D, AnimationPlayer e peças automaticamente!

@export_file("*.json") var caminho_manifesto: String = "res://assets/kuroi/kuroi_godot_3d.json"
@export_dir var pasta_pecas_glb: String = "res://assets/kuroi/pecas"
@export var usar_anime_look_se_existir: bool = true
@export var esp_contorno: float = 0.012
@export var cor_contorno: Color = Color(0.055, 0.035, 0.1, 1.0)

var skeleton: Skeleton3D
var anim_player: AnimationPlayer
var anim: KuroiAnimBridge = KuroiAnimBridge.new()

var slots_instanciados: Dictionary = {}
var pecas: Dictionary = {}
var cores: Dictionary = {"pele": Color(0.97, 0.80, 0.70), "cabelo": Color(0.86, 0.90, 0.95), "olho": Color(0.25, 0.80, 0.68)}
var cores_slot: Dictionary = {}
var regras_esconde: Dictionary = {}
var ossos_padrao_slot: Dictionary = {}
var _attachments: Dictionary = {}
var _pronto: bool = false
var _aplicar_cel_base: bool = true

class KuroiAnimBridge extends RefCounted:
\tvar player: AnimationPlayer = null
\tvar estado: String = "idle"
\tvar vel01: float = 0.0
\tvar carga: float = 0.0
\tvar com_arco: bool = false

\tfunc tocar(novo: String) -> void:
\t\tif novo == estado and player != null and player.is_playing():
\t\t\treturn
\t\testado = novo
\t\tif player == null:
\t\t\treturn
\t\tvar alvo := novo
\t\tif not player.has_animation(alvo):
\t\t\tif novo == "correr" and player.has_animation("walk"):
\t\t\t\talvo = "walk"
\t\t\telif player.has_animation("idle"):
\t\t\t\talvo = "idle"
\t\tif player.has_animation(alvo):
\t\t\tplayer.play(alvo, 0.12)

\tfunc atualizar(_delta: float) -> void:
\t\tif player == null:
\t\t\treturn
\t\tplayer.speed_scale = lerpf(0.85, 1.35, vel01) if estado == "correr" else 1.0

func _ready() -> void:
\tpreparar()

func preparar() -> void:
\tif _pronto:
\t\treturn
\t_pronto = true
\t_encontrar_nos(self)
\tanim.player = anim_player
\t_carregar_manifesto()
\tif _aplicar_cel_base:
\t\t_aplicar_estilo_e_cores("corpo", _coletar_meshes(self))

func _encontrar_nos(no: Node) -> void:
\tif no is Skeleton3D and skeleton == null:
\t\tskeleton = no
\telif no is AnimationPlayer and anim_player == null:
\t\tanim_player = no
\tfor filho in no.get_children():
\t\t_encontrar_nos(filho)

func _carregar_manifesto() -> void:
\tif not FileAccess.file_exists(caminho_manifesto):
\t\treturn
\tvar txt := FileAccess.get_file_as_string(caminho_manifesto)
\tvar json = JSON.parse_string(txt)
\tif typeof(json) != TYPE_DICTIONARY:
\t\treturn
\tvar contrato: Dictionary = json.get("contratoModular", {})
\tfor s in contrato.get("slotsDisponiveis", []):
\t\tvar sid := str(s.get("slot", ""))
\t\tvar esc: Array = s.get("esconde", [])
\t\tif esc.size() > 0:
\t\t\tregras_esconde[sid] = esc
\t\tossos_padrao_slot[sid] = str(s.get("ossoPadrao", "mixamorig_Spine2"))
\tvar vis: Dictionary = json.get("visual", {})
\tif vis.has("bordaEscuraJogo"):
\t\tif bool(vis.get("bordaEscuraJogo", true)) and vis.has("espessuraBorda"):
\t\t\tesp_contorno = float(vis.get("espessuraBorda", esp_contorno))
\t\telif not bool(vis.get("bordaEscuraJogo", true)):
\t\t\tesp_contorno = 0.0
\tif vis.has("corBorda"):
\t\tcor_contorno = Color.html(str(vis.get("corBorda", "#0e091a")))
\t_aplicar_cel_base = bool(vis.get("celShading", true)) or esp_contorno > 0.0

## Auto-descobre um .GLB na pasta_pecas_glb (ex: res://assets/kuroi/pecas/<parte_id>.glb)
func definir_peca(slot_id: String, parte_id: String) -> void:
\tpreparar()
\tpecas[slot_id] = parte_id
\tif parte_id == "":
\t\tdesequipar_slot(slot_id)
\t\treturn
\tvar caminhos := [
\t\t"%s/%s.glb" % [pasta_pecas_glb, parte_id],
\t\t"%s/parte_%s.glb" % [pasta_pecas_glb, parte_id],
\t\t"%s/peca_%s_origem.glb" % [pasta_pecas_glb, parte_id],
\t\t"%s/parte_%s.glb" % [pasta_pecas_glb, slot_id],
\t]
\tfor cam in caminhos:
\t\tif ResourceLoader.exists(cam):
\t\t\tvar cena := load(cam) as PackedScene
\t\t\tvar osso := str(ossos_padrao_slot.get(slot_id, "mixamorig_Spine2"))
\t\t\tequipar_slot(slot_id, cena, osso)
\t\t\treturn
\t# Fallback: se a malha ja existir dentro do .glb principal com nome "slot_<slot_id>", mostra/oculta
\t_atualizar_ocultacao_slots()

## Equipa um .GLB modular exportado pelo Kuroi Studio (SkinnedMesh ou peça estática presa a osso).
func equipar_slot(slot_id: String, cena_peca: PackedScene, osso_alvo: String = "") -> Node:
\tpreparar()
\tdesequipar_slot(slot_id)
\tif cena_peca == null:
\t\treturn null
\tif osso_alvo == "":
\t\tosso_alvo = str(ossos_padrao_slot.get(slot_id, "mixamorig_RightHand"))
\tvar instancia := cena_peca.instantiate()
\tvar lista_meshes: Array[MeshInstance3D] = []
\tvar tem_skin := _contem_mesh_com_skin(instancia)
\tif tem_skin and skeleton != null:
\t\tlista_meshes = _reparentar_meshes_para_skeleton(instancia, skeleton)
\t\tinstancia.queue_free()
\t\tslots_instanciados[slot_id] = lista_meshes
\telse:
\t\tvar attach := _obter_ou_criar_attachment(osso_alvo)
\t\tattach.add_child(instancia)
\t\tslots_instanciados[slot_id] = [instancia]
\t\tlista_meshes = _coletar_meshes(instancia)
\t_aplicar_estilo_e_cores(slot_id, lista_meshes)
\t_atualizar_ocultacao_slots()
\treturn instancia

func desequipar_slot(slot_id: String) -> void:
\tif slots_instanciados.has(slot_id):
\t\tvar itens = slots_instanciados[slot_id]
\t\tif typeof(itens) == TYPE_ARRAY:
\t\t\tfor no in itens:
\t\t\t\tif is_instance_valid(no):
\t\t\t\t\tno.queue_free()
\t\telif is_instance_valid(itens):
\t\t\titens.queue_free()
\t\tslots_instanciados.erase(slot_id)
\t_atualizar_ocultacao_slots()

func vestir(equip: Dictionary) -> void:
\tpreparar()
\tvar itens_script = load("res://scripts/core/itens.gd") if ResourceLoader.exists("res://scripts/core/itens.gd") else null
\tfor slot_existente in slots_instanciados.keys():
\t\tif not equip.has(slot_existente) and slot_existente != "corpo":
\t\t\tdesequipar_slot(slot_existente)
\tfor slot in equip.keys():
\t\tvar inst: Dictionary = equip[slot]
\t\tvar parte := str(inst.get("parte", inst.get("id", "")))
\t\tif itens_script != null and itens_script.has_method("por_id"):
\t\t\tvar it: Dictionary = itens_script.por_id(str(inst.get("id", "")))
\t\t\tparte = str(it.get("parte", parte))
\t\t\tif it.get("c1", null) != null:
\t\t\t\tcores_slot[slot] = {"p1": it["c1"], "p2": it.get("c2", it["c1"])}
\t\tdefinir_peca(str(slot), parte)
\tanim.com_arco = equip.has("arma")
\tif equip.has("arma"):
\t\tdefinir_peca("costas", "aljava")

func definir_cor_slot(slot_id: String, cor_p1: Color, cor_p2: Color = Color.WHITE) -> void:
\tcores_slot[slot_id] = {"p1": cor_p1, "p2": cor_p2}
\tvar meshes := _meshes_do_slot(slot_id)
\t_aplicar_estilo_e_cores(slot_id, meshes)

func definir_cor(papel: String, c: Color) -> void:
\tcores[papel] = c

func aplicar_cor_slot(slot_id: String, cor_p1: Color) -> void:
\tdefinir_cor_slot(slot_id, cor_p1, cor_p1)

func peca_do_slot(slot_id: String) -> String:
\treturn str(pecas.get(slot_id, ""))

func tocar_animacao(estado: String) -> void:
\tanim.tocar(estado)

func arma_mirando(_m: bool) -> void:
\tpass

func pos_mao() -> Vector3:
\tif skeleton == null:
\t\treturn global_position + Vector3(0, 1.3, 0)
\tvar i := skeleton.find_bone("mixamorig_LeftHand")
\tif i < 0:
\t\ti = skeleton.find_bone("mixamorig_RightHand")
\tif i < 0:
\t\treturn global_position + Vector3(0, 1.3, 0)
\treturn skeleton.to_global(skeleton.get_bone_global_pose(i).origin)

func _atualizar_ocultacao_slots() -> void:
\tvar ocultos := {}
\tfor slot_ativo in pecas.keys():
\t\tif str(pecas[slot_ativo]) == "":
\t\t\tcontinue
\t\tfor alvo in regras_esconde.get(slot_ativo, []):
\t\t\tocultos[str(alvo)] = true
\tfor slot_chave in slots_instanciados.keys():
\t\tvar vis := not ocultos.has(slot_chave)
\t\tfor no in _nos_do_slot(slot_chave):
\t\t\tif no is Node3D:
\t\t\t\tno.visible = vis
\t# Tambem respeita meshes embutidos no .glb principal com prefixo "slot_"
\tif skeleton != null:
\t\tfor c in skeleton.get_children():
\t\t\tif c is MeshInstance3D and c.name.begins_with("slot_"):
\t\t\t\tvar s_nome := c.name.substr(5)
\t\t\t\tc.visible = not ocultos.has(s_nome)

func _aplicar_estilo_e_cores(slot_id: String, meshes: Array[MeshInstance3D]) -> void:
\tvar anime_cls = load("res://scripts/personagem/anime_look.gd") if (usar_anime_look_se_existir and ResourceLoader.exists("res://scripts/personagem/anime_look.gd")) else null
\tvar sh_anime: Shader = load("res://assets/shaders/anime.gdshader") if (usar_anime_look_se_existir and ResourceLoader.exists("res://assets/shaders/anime.gdshader")) else null
\tvar sh_linha: Shader = load("res://assets/shaders/contorno.gdshader") if (usar_anime_look_se_existir and ResourceLoader.exists("res://assets/shaders/contorno.gdshader")) else null
\tvar ov: Dictionary = cores_slot.get(slot_id, {})
\tfor m in meshes:
\t\tif m.mesh == null:
\t\t\tcontinue
\t\tif ov.has("p1"):
\t\t\tvar mat := m.get_active_material(0)
\t\t\tif mat is BaseMaterial3D:
\t\t\t\tvar copia := mat.duplicate() as BaseMaterial3D
\t\t\t\tcopia.albedo_color = ov["p1"]
\t\t\t\tm.set_surface_override_material(0, copia)
\t\tif sh_anime != null:
\t\t\tfor i in range(m.mesh.get_surface_count()):
\t\t\t\tvar orig := m.get_active_material(i)
\t\t\t\tvar sm := ShaderMaterial.new()
\t\t\t\tsm.shader = sh_anime
\t\t\t\tif orig is BaseMaterial3D:
\t\t\t\t\tvar bm := orig as BaseMaterial3D
\t\t\t\t\tsm.set_shader_parameter("cor", bm.albedo_color)
\t\t\t\t\tif bm.albedo_texture != null:
\t\t\t\t\t\tsm.set_shader_parameter("usa_tex", true)
\t\t\t\t\t\tsm.set_shader_parameter("albedo_tex", bm.albedo_texture)
\t\t\t\t\tif bm.emission_enabled:
\t\t\t\t\t\tsm.set_shader_parameter("emissao", bm.emission)
\t\t\t\tif esp_contorno > 0.0 and sh_linha != null:
\t\t\t\t\tvar lm := ShaderMaterial.new()
\t\t\t\t\tlm.shader = sh_linha
\t\t\t\t\tlm.set_shader_parameter("cor_linha", cor_contorno)
\t\t\t\t\tlm.set_shader_parameter("espessura_perto", maxf(0.001, esp_contorno * 0.25))
\t\t\t\t\tlm.set_shader_parameter("espessura_longe", esp_contorno)
\t\t\t\t\tsm.next_pass = lm
\t\t\t\tm.set_surface_override_material(i, sm)
\t\telif anime_cls != null:
\t\t\tanime_cls.aplicar(m, esp_contorno)

func _nos_do_slot(slot_id: String) -> Array:
\tvar out: Array = []
\tvar v = slots_instanciados.get(slot_id, [])
\tif typeof(v) == TYPE_ARRAY:
\t\tfor n in v:
\t\t\tif is_instance_valid(n):
\t\t\t\tout.append(n)
\telif is_instance_valid(v):
\t\tout.append(v)
\treturn out

func _meshes_do_slot(slot_id: String) -> Array[MeshInstance3D]:
\tvar lista: Array[MeshInstance3D] = []
\tfor n in _nos_do_slot(slot_id):
\t\tlista.append_array(_coletar_meshes(n))
\treturn lista

func _obter_ou_criar_attachment(nome_osso: String) -> Node3D:
\tif skeleton == null:
\t\treturn self
\tif _attachments.has(nome_osso) and is_instance_valid(_attachments[nome_osso]):
\t\treturn _attachments[nome_osso]
\tvar ba := BoneAttachment3D.new()
\tba.bone_name = nome_osso
\tskeleton.add_child(ba)
\t_attachments[nome_osso] = ba
\treturn ba

func _contem_mesh_com_skin(no: Node) -> bool:
\tfor m in _coletar_meshes(no):
\t\tif m.skin != null:
\t\t\treturn true
\treturn false

func _reparentar_meshes_para_skeleton(raiz: Node, skel: Skeleton3D) -> Array[MeshInstance3D]:
\tvar movidos: Array[MeshInstance3D] = []
\tfor m in _coletar_meshes(raiz):
\t\tvar pai := m.get_parent()
\t\tif pai:
\t\t\tpai.remove_child(m)
\t\tskel.add_child(m)
\t\tm.skeleton = NodePath("..")
\t\tmovidos.append(m)
\treturn movidos

func _coletar_meshes(no: Node) -> Array[MeshInstance3D]:
\tvar lista: Array[MeshInstance3D] = []
\tif no is MeshInstance3D:
\t\tlista.append(no)
\tfor c in no.get_children():
\t\tlista.append_array(_coletar_meshes(c))
\treturn lista
`;

  downloadTextFile('KuroiModular3D.gd', gdScript);
}

export async function exportGodotVFX3DPackage(item: VFX3DItem): Promise<void> {
  const safeSlug =
    item.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'kuroi_vfx';
  const glbFilename = `vfx_${safeSlug}.glb`;

  // Clone visualGroup at origin for clean game-ready VFX prefab
  const exportGrp = item.visualGroup.clone(true);
  exportGrp.position.set(0, 0, 0);
  await exportObjectToGLB(exportGrp, glbFilename);

  const manifest = {
    formato: 'kuroi_vfx_3d_v1',
    nome: item.name,
    tipo: item.kind,
    glb: glbFilename,
    comportamento: item.motionBehavior,
    alturaQueda: item.dropHeight,
    velocidade: item.speed,
    escala: item.scale,
    corPrincipal: item.color,
    corEmissao: item.emissiveColor,
    intensidadeEmissao: item.emissiveIntensity,
    corImpacto: item.impactColor,
    particulasImpacto: item.particleBurst,
    ossoAnexado: item.boneId || null,
  };
  downloadTextFile(`vfx_${safeSlug}.json`, JSON.stringify(manifest, null, 2), 'application/json');

  const gdVfx = `extends Node3D
class_name KuroiVFX3D

## Prefab de Skill / VFX 3D gerado pelo Kuroi Studio para Godot 4.
## 1. Coloque "${glbFilename}" e "vfx_${safeSlug}.json" em res://assets/kuroi/vfx/
## 2. Anexe este script a um Node3D com o .GLB como filho e chame disparar(posicao_alvo)!

@export var comportamento: String = "${item.motionBehavior}"
@export var altura_queda: float = ${item.dropHeight.toFixed(2)}
@export var velocidade: float = ${item.speed.toFixed(2)}
@export var escala_vfx: float = ${item.scale.toFixed(2)}
@export var cor_impacto: Color = Color.html("${item.impactColor}")
@export var emitir_particulas: bool = ${item.particleBurst ? 'true' : 'false'}

var _visual: Node3D
var _ring: MeshInstance3D
var _particles: GPUParticles3D

func _ready() -> void:
\tscale = Vector3.ONE * escala_vfx
\tif get_child_count() > 0 and get_child(0) is Node3D:
\t\t_visual = get_child(0)
\t_criar_anel_e_particulas()

func disparar(pos_alvo: Vector3) -> void:
\tglobal_position = pos_alvo
\tvisible = true
\tif comportamento == "drop_impact" and _visual != null:
\t\t_visual.position = Vector3(0, altura_queda, 0)
\t\tvar tw := create_tween()
\t\ttw.tween_property(_visual, "position:y", 0.0, 0.42 / maxf(0.1, velocidade)).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
\t\ttw.tween_callback(_ao_impactar)
\telif comportamento == "aoe_expand" and _visual != null:
\t\t_visual.scale = Vector3.ONE * 0.35
\t\tvar tw := create_tween()
\t\ttw.tween_property(_visual, "scale", Vector3.ONE * 1.8, 1.1 / maxf(0.1, velocidade))
\t\t_ao_impactar()
\telif comportamento == "projectile_forward" and _visual != null:
\t\t_visual.position = Vector3.ZERO
\t\tvar tw := create_tween()
\t\ttw.tween_property(_visual, "position:z", 4.0, 1.2 / maxf(0.1, velocidade))
\t\ttw.tween_callback(_ao_impactar)
\telse:
\t\t_ao_impactar()

func _ao_impactar() -> void:
\tif _ring != null:
\t\t_ring.visible = true
\t\t_ring.scale = Vector3.ONE * 0.35
\t\tvar mat := _ring.material_override as StandardMaterial3D
\t\tif mat:
\t\t\tmat.albedo_color.a = 0.95
\t\tvar tw := create_tween().set_parallel(true)
\t\ttw.tween_property(_ring, "scale", Vector3.ONE * 2.4, 0.55)
\t\tif mat:
\t\t\ttw.tween_property(mat, "albedo_color:a", 0.0, 0.55)
\tif emitir_particulas and _particles != null:
\t\t_particles.restart()
\t\t_particles.emitting = true

func _criar_anel_e_particulas() -> void:
\t_ring = MeshInstance3D.new()
\tvar torus := TorusMesh.new()
\ttorus.inner_radius = 0.45
\ttorus.outer_radius = 0.72
\t_ring.mesh = torus
\t_ring.visible = false
\tvar rmat := StandardMaterial3D.new()
\trmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
\trmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
\trmat.albedo_color = cor_impacto
\t_ring.material_override = rmat
\tadd_child(_ring)

\tif emitir_particulas:
\t\t_particles = GPUParticles3D.new()
\t\t_particles.one_shot = true
\t\t_particles.explosiveness = 0.92
\t\t_particles.amount = 36
\t\t_particles.lifetime = 0.65
\t\tvar pmat := ParticleProcessMaterial.new()
\t\tpmat.direction = Vector3(0, 1, 0)
\t\tpmat.spread = 80.0
\t\tpmat.initial_velocity_min = 2.0
\t\tpmat.initial_velocity_max = 5.5
\t\t_particles.process_material = pmat
\t\tvar sphere := SphereMesh.new()
\t\tsphere.radius = 0.06
\t\tsphere.height = 0.12
\t\t_particles.draw_pass_1 = sphere
\t\tadd_child(_particles)
`;
  downloadTextFile(`KuroiVFX3D_${safeSlug}.gd`, gdVfx);
}

export interface Godot2DExportOptions {
  rig: CutoutRigState;
  frames: AnimFrameMeta[];
  fps: number;
  canvasW: number;
  canvasH: number;
  spriteSheetDataUrl?: string | null;
}

export function exportGodot2DPackage(opts: Godot2DExportOptions): void {
  const { rig, frames, fps, canvasW, canvasH, spriteSheetDataUrl } = opts;

  const customImages: Record<string, string> = {};
  rig.bones.forEach((b) => {
    if (b.customImage) customImages[b.id] = b.customImage;
  });

  const payload = {
    formato: 'kuroi_godot_2d_v1',
    geradoEm: new Date().toISOString(),
    canvas: { width: canvasW, height: canvasH },
    animacao: {
      fps,
      totalQuadros: frames.length,
      quadrosHold: frames.map((f, idx) => ({
        indice: idx,
        nome: f.name,
        duracao: f.duration || 1,
      })),
      spriteSheet: spriteSheetDataUrl ? 'kuroi_spritesheet_godot.png' : null,
    },
    rigCutout: {
      ativo: rig.enabled,
      rootOffset: rig.rootOffset,
      ossos: rig.bones.map((b) => ({
        id: b.id,
        nome: b.name,
        parentId: b.parentId,
        x: b.x,
        y: b.y,
        length: b.length,
        angleDeg: b.angle,
        width: b.width,
        color: b.color,
        shape: b.shape,
        zOrder: b.zOrder,
        imageScale: b.imageScale ?? 1,
        temImagem: Boolean(b.customImage),
      })),
      keyframes: rig.keyframes.map((kf) => ({
        frameIndex: kf.frameIndex,
        ease: kf.ease || 'easeInOut',
        rootOffset: kf.rootOffset,
        angles: kf.angles,
      })),
      imagensBase64: customImages,
    },
  };

  downloadTextFile(
    'kuroi_rig_2d.json',
    JSON.stringify(payload, null, 2),
    'application/json'
  );

  // Download spritesheet PNG alongside if provided
  if (spriteSheetDataUrl) {
    const a = document.createElement('a');
    a.download = 'kuroi_spritesheet_godot.png';
    a.href = spriteSheetDataUrl;
    a.click();
  }

  const gd2d = `extends Node2D
class_name KuroiCutout2D

## Loader gerado pelo Kuroi Studio para Cut-Out Rig 2D + Keyframes na Godot 4.
## 1. Coloque "kuroi_rig_2d.json" (e "kuroi_spritesheet_godot.png" opcional) no seu projeto.
## 2. Anexe este script a um Node2D na sua cena 2D.

@export_file("*.json") var caminho_rig_json: String = "res://assets/personagem_2d/kuroi_rig_2d.json"
@export var reproduzir_automatico: bool = true

var _ossos: Dictionary = {}
var _dados_ossos: Dictionary = {}
var _keyframes: Array = []
var _fps: float = 12.0
var _tempo: float = 0.0
var _max_frame: int = 1
var _tocando: bool = true

func _ready() -> void:
\t_tocando = reproduzir_automatico
\tcarregar_rig_json(caminho_rig_json)

func carregar_rig_json(caminho: String) -> void:
\tif not FileAccess.file_exists(caminho):
\t\tpush_warning("KuroiCutout2D: JSON nao encontrado em " + caminho)
\t\treturn
\tvar txt := FileAccess.get_file_as_string(caminho)
\tvar dados = JSON.parse_string(txt)
\tif typeof(dados) != TYPE_DICTIONARY:
\t\treturn

\tfor filho in get_children():
\t\tfilho.queue_free()
\t_ossos.clear()
\t_dados_ossos.clear()

\tvar anim: Dictionary = dados.get("animacao", {})
\t_fps = float(anim.get("fps", 12.0))
\t_max_frame = maxi(1, int(anim.get("totalQuadros", 1)) - 1)

\tvar rig: Dictionary = dados.get("rigCutout", {})
\tvar lista_ossos: Array = rig.get("ossos", [])
\tvar imgs: Dictionary = rig.get("imagensBase64", {})
\t_keyframes = rig.get("keyframes", [])
\t_keyframes.sort_custom(func(a, b): return int(a["frameIndex"]) < int(b["frameIndex"]))

\t# 1. Criar hierarquia de pivôs Node2D + Sprites
\tfor b in lista_ossos:
\t\tvar bid: String = b["id"]
\t\tvar piv := Node2D.new()
\t\tpiv.name = bid
\t\tpiv.position = Vector2(float(b["x"]), float(b["y"]))
\t\tpiv.rotation_degrees = float(b["angleDeg"])
\t\tpiv.z_index = int(b.get("zOrder", 0))
\t\t_ossos[bid] = piv
\t\t_dados_ossos[bid] = b

\t\tvar b64: String = imgs.get(bid, "")
\t\tif b64 != "":
\t\t\tvar tex := _texture_de_data_url(b64)
\t\t\tif tex != null:
\t\t\t\tvar sp := Sprite2D.new()
\t\t\t\tsp.texture = tex
\t\t\t\tvar comp := float(b.get("length", 60.0))
\t\t\t\tvar esc_img := float(b.get("imageScale", 1.0))
\t\t\t\tvar draw_w := comp * 1.15 * esc_img
\t\t\t\tvar fator := draw_w / maxf(1.0, float(tex.get_width()))
\t\t\t\tsp.scale = Vector2(fator, fator)
\t\t\t\tsp.centered = false
\t\t\t\tsp.offset = Vector2(-tex.get_width() * 0.08, -tex.get_height() * 0.5)
\t\t\t\tpiv.add_child(sp)
\t\telse:
\t\t\tvar poly := Polygon2D.new()
\t\t\tvar L := float(b.get("length", 50.0))
\t\t\tvar W := float(b.get("width", 20.0)) * 0.45
\t\t\tpoly.polygon = PackedVector2Array([Vector2(0, -W), Vector2(L, -W * 0.75), Vector2(L, W * 0.75), Vector2(0, W)])
\t\t\tpoly.color = Color.html(str(b.get("color", "#4f8ff7")))
\t\t\tpiv.add_child(poly)

\t# 2. Ligar pais e filhos
\tfor b in lista_ossos:
\t\tvar bid: String = b["id"]
\t\tvar pid = b.get("parentId", null)
\t\tif pid != null and _ossos.has(str(pid)):
\t\t\t_ossos[str(pid)].add_child(_ossos[bid])
\t\telse:
\t\t\tadd_child(_ossos[bid])

func _process(delta: float) -> void:
\tif not _tocando or _keyframes.size() < 2:
\t\treturn
\t_tempo += delta * _fps
\tvar ultimo_kf := float(_keyframes[_keyframes.size() - 1]["frameIndex"])
\tvar ciclo := maxf(1.0, maxf(ultimo_kf, float(_max_frame)))
\tvar quadro := fmod(_tempo, ciclo)
\t_aplicar_frame(quadro)

func tocar_animacao(ativar: bool) -> void:
\t_tocando = ativar

func _aplicar_frame(q: float) -> void:
\tvar prev: Dictionary = _keyframes[0]
\tvar prox: Dictionary = _keyframes[_keyframes.size() - 1]
\tfor i in range(_keyframes.size() - 1):
\t\tif float(_keyframes[i]["frameIndex"]) <= q and float(_keyframes[i + 1]["frameIndex"]) >= q:
\t\t\tprev = _keyframes[i]
\t\t\tprox = _keyframes[i + 1]
\t\t\tbreak
\tvar span := maxf(0.001, float(prox["frameIndex"]) - float(prev["frameIndex"]))
\tvar raw_t := clampf((q - float(prev["frameIndex"])) / span, 0.0, 1.0)
\tvar ease_tipo: String = str(prev.get("ease", "easeInOut"))
\tvar t := 0.0 if ease_tipo == "step" else (raw_t if ease_tipo == "linear" else ease(raw_t, -2.0))

\tvar ang_a: Dictionary = prev.get("angles", {})
\tvar ang_b: Dictionary = prox.get("angles", {})
\tfor bid in _ossos.keys():
\t\tvar piv: Node2D = _ossos[bid]
\t\tvar base_ang := float(_dados_ossos[bid].get("angleDeg", 0.0))
\t\tvar a0 := float(ang_a.get(bid, base_ang))
\t\tvar a1 := float(ang_b.get(bid, base_ang))
\t\tpiv.rotation_degrees = rad_to_deg(lerp_angle(deg_to_rad(a0), deg_to_rad(a1), t))

func _texture_de_data_url(data_url: String) -> ImageTexture:
\tvar virgula := data_url.find(",")
\tif virgula < 0:
\t\treturn null
\tvar raw := Marshalls.base64_to_raw(data_url.substr(virgula + 1))
\tvar img := Image.new()
\tif img.load_png_from_buffer(raw) != OK:
\t\treturn null
\treturn ImageTexture.create_from_image(img)
`;

  downloadTextFile('KuroiCutout2D.gd', gd2d);
}
