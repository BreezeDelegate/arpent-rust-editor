// Arpent Menus : affiche les ecrans faits avec Arpent Rust Editor, et branche les fils poses sur la carte. Outil non officiel, sans lien avec Facepunch.
// Ce fichier ne change pas d'un serveur a l'autre : seules les donnees, dans oxide/data/ArpentMenus, sont differentes.
using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Oxide.Core;
using Oxide.Game.Rust.Cui;
using UnityEngine;

namespace Oxide.Plugins
{
    [Info("ArpentMenus", "Arpent Rust Editor", "1.1.0")]
    [Description("Ecrans et fils electriques faits avec Arpent Rust Editor")]
    class ArpentMenus : RustPlugin
    {
        class Index { public int version; public List<string> ecrans = new List<string>(); }
        class Ecran { public int version; public string id = "", nom = "", affichage = "", commande = "", cui = ""; public bool reserve; public List<string> racines = new List<string>(), images = new List<string>(); }
        class Image { public string type = "", base64 = ""; }
        readonly Dictionary<string, Ecran> ecrans = new Dictionary<string, Ecran>();
        readonly Dictionary<string, string> commandes = new Dictionary<string, string>();

        T Lis<T>(string nom) where T : class
        {
            if (!Interface.Oxide.DataFileSystem.ExistsDatafile("ArpentMenus/" + nom)) return null;
            try { return Interface.Oxide.DataFileSystem.ReadObject<T>("ArpentMenus/" + nom); }
            catch (Exception e) { PrintError("Fichier illisible, ignore : " + nom + " (" + e.Message + ")"); return null; }
        }

        void OnServerInitialized()
        {
            var fils = Fils();
            var index = Lis<Index>("index");
            if (index == null && fils) return;
            if (index == null) { PrintWarning("Aucun ecran : copie le dossier oxide/data/ArpentMenus donne par l'editeur."); return; }
            var numeros = new Dictionary<string, string>();
            foreach (var id in index.ecrans)
            {
                var s = Lis<Ecran>(id);
                if (s == null || string.IsNullOrEmpty(s.cui)) { PrintError("Ecran absent : " + id); continue; }
                foreach (var nom in s.images)
                {
                    string no;
                    if (!numeros.TryGetValue(nom, out no)) numeros[nom] = no = Range(nom);
                    s.cui = no != null ? s.cui.Replace("arpent:" + nom, no) : SansImage(s.cui, "arpent:" + nom);
                }
                ecrans[id] = s;
                if (s.reserve) permission.RegisterPermission("arpentmenus." + id, this);
                if (!string.IsNullOrEmpty(s.commande)) { commandes[s.commande] = id; cmd.AddChatCommand(s.commande, this, nameof(ParChat)); }
            }
            foreach (var j in BasePlayer.activePlayerList) Permanents(j);
            Puts(ecrans.Count + " ecran(s) charge(s)");
        }

        // ---- fils : la carte les transporte dans une couche a part ; chaque appareil y est designe par son modele et sa place
        readonly HashSet<ulong> branches = new HashSet<ulong>();
        bool Fils()
        {
            byte[] d;
            try { d = World.GetMap("arpent.fils"); } catch { d = null; }
            if (d == null || d.Length == 0) return false;
            JArray L;
            try { L = (JArray)JObject.Parse(System.Text.Encoding.UTF8.GetString(d))["fils"]; }
            catch (Exception e) { PrintError("Fils de la carte illisibles : " + e.Message); return true; }
            var par = new Dictionary<uint, List<IOEntity>>();
            foreach (var x in BaseNetworkable.serverEntities)
            {
                var io = x as IOEntity;
                if (io == null || io.IsDestroyed) continue;
                List<IOEntity> l;
                if (!par.TryGetValue(io.prefabID, out l)) par[io.prefabID] = l = new List<IOEntity>();
                l.Add(io);
            }
            int faits = 0, deja = 0, absents = 0, refuses = 0;
            foreach (var f in L)
            {
                try
                {
                    IOEntity a = Appareil(par, f["a"]), b = Appareil(par, f["b"]);
                    int s = (int)f["s"], e = (int)f["e"];
                    if (a == null || b == null) { absents++; continue; }
                    if (s < 0 || e < 0 || s >= a.outputs.Length || e >= b.inputs.Length || a.outputs[s].type != b.inputs[e].type) { refuses++; continue; }
                    var pa = a.outputs[s].connectedTo.Get(true);
                    var pb = b.inputs[e].connectedTo.Get(true);
                    if (pa == b && a.outputs[s].connectedToSlot == e) { deja++; Garde(a, b); continue; }      // redemarrage : la sauvegarde du serveur l'a garde
                    if (pa != null || pb != null) { refuses++; continue; }
                    // le jeu range les points de l'arrivee vers le depart, vus depuis l'appareil de depart
                    var points = new List<Vector3> { a.transform.InverseTransformPoint(b.transform.TransformPoint(b.inputs[e].handlePosition)) };
                    var P = (JArray)f["p"];
                    for (var i = P.Count - 1; i >= 0; i--) points.Add(a.transform.InverseTransformPoint(new Vector3((float)P[i][0], (float)P[i][1], (float)P[i][2])));
                    points.Add(a.outputs[s].handlePosition);
                    var mou = new List<float>();
                    foreach (var p in points) mou.Add(0f);
                    a.ConnectTo(b, s, e, points, mou, new IOEntity.LineAnchor[0], (WireTool.WireColour)Mathf.Clamp((int)f["c"], 0, 10));
                    Garde(a, b); faits++;
                }
                catch (Exception e) { refuses++; PrintError("Fil ignore : " + e.Message); }
            }
            Puts(faits + " fil(s) branche(s), " + deja + " deja en place" + (absents > 0 ? ", " + absents + " sans leur appareil" : "") + (refuses > 0 ? ", " + refuses + " impossible(s)" : ""));
            return true;
        }
        void Garde(IOEntity a, IOEntity b) { branches.Add(a.net.ID.Value); branches.Add(b.net.ID.Value); }
        static IOEntity Appareil(Dictionary<uint, List<IOEntity>> par, JToken r)
        {
            List<IOEntity> l;
            if (!par.TryGetValue((uint)r[0], out l)) return null;
            var p = new Vector3((float)r[1], (float)r[2], (float)r[3]);
            IOEntity m = null;
            var dm = 0.1f;
            foreach (var x in l) { var d = Vector3.Distance(x.transform.position, p); if (d < dm) { dm = d; m = x; } }
            return m;
        }
        // Les joueurs ne coupent pas les fils de la carte et ne ramassent pas ses appareils.
        object OnWireClear(BasePlayer j, IOEntity a, int prise, IOEntity b, bool entree) { return a != null && b != null && a.net != null && b.net != null && branches.Contains(a.net.ID.Value) && branches.Contains(b.net.ID.Value) ? (object)false : null; }
        object CanPickupEntity(BasePlayer j, BaseEntity x) { return x != null && x.net != null && branches.Contains(x.net.ID.Value) ? (object)false : null; }

        // Image absente ou illisible : l'element garde sa place et son contenu, sans image. Le reste de l'ecran marche.
        string SansImage(string cui, string png)
        {
            var L = JArray.Parse(cui);
            foreach (var e in L)
            {
                var c = e["components"] as JArray;
                if (c == null) continue;
                for (var i = c.Count - 1; i >= 0; i--) if ((string)c[i]["png"] == png) c.RemoveAt(i);
            }
            return L.ToString(Formatting.None);
        }

        string Range(string nom)
        {
            var i = Lis<Image>("images/" + nom.Replace('.', '-'));
            if (i == null) { PrintError("Image absente : " + nom); return null; }
            try { return FileStorage.server.StoreByCrc(CommunityEntity.ServerInstance.net.ID, i.type == "jpg" ? FileStorage.Type.jpg : FileStorage.Type.png, Convert.FromBase64String(i.base64)).ToString(); }
            catch (Exception e) { PrintError("Image illisible : " + nom + " (" + e.Message + ")"); return null; }
        }

        void Unload() { foreach (var j in BasePlayer.activePlayerList) foreach (var s in ecrans.Values) Ferme(j, s); }
        void OnPlayerSleepEnded(BasePlayer j) => Permanents(j);
        void Permanents(BasePlayer j) { if (j == null || !j.IsConnected || j.IsSleeping()) return; foreach (var s in ecrans.Values) if (s.affichage == "toujours") Ouvre(j, s, false); }
        void ParChat(BasePlayer j, string commande, string[] args) { string id; if (commandes.TryGetValue(commande.ToLower(), out id)) Ouvre(j, ecrans[id], true); }

        void Ouvre(BasePlayer j, Ecran s, bool dit)
        {
            if (s.reserve && !permission.UserHasPermission(j.UserIDString, "arpentmenus." + s.id)) { if (dit) SendReply(j, lang.GetMessage("Reserve", this, j.UserIDString)); return; }
            Ferme(j, s);
            var texte = JsonConvert.ToString(j.displayName ?? "");
            CuiHelper.AddUi(j, s.cui.Replace("{joueur}", texte.Substring(1, texte.Length - 2)).Replace("{connectes}", BasePlayer.activePlayerList.Count.ToString()));
        }
        void Ferme(BasePlayer j, Ecran s) { foreach (var r in s.racines) CuiHelper.DestroyUi(j, r); }

        [ConsoleCommand("arpentmenus.ouvrir")]
        void CmdOuvrir(ConsoleSystem.Arg a) { var j = a.Player(); Ecran s; if (j != null && ecrans.TryGetValue(a.GetString(0), out s)) Ouvre(j, s, true); }
        [ConsoleCommand("arpentmenus.fermer")]
        void CmdFermer(ConsoleSystem.Arg a) { var j = a.Player(); Ecran s; if (j != null && ecrans.TryGetValue(a.GetString(0), out s)) Ferme(j, s); }

        protected override void LoadDefaultMessages()
        {
            lang.RegisterMessages(new Dictionary<string, string> { ["Reserve"] = "This screen is reserved." }, this);
            lang.RegisterMessages(new Dictionary<string, string> { ["Reserve"] = "Cet écran est réservé." }, this, "fr");
        }
    }
}
