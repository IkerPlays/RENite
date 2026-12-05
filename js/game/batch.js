// Merges static scenery into a few large meshes, so the GPU gets dozens of draw calls instead of hundreds.
window.REN = window.REN || {};

REN.batch = (() => {
  const CELL = 48; // size of each map square, so off screen scenery is still skipped

  function merge(parts, material) {
    let vertices = 0, indices = 0;
    parts.forEach(({ geometry }) => {
      vertices += geometry.attributes.position.count;
      indices += geometry.index ? geometry.index.count : geometry.attributes.position.count;
    });
    const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), uv = new Float32Array(vertices * 2);
    const index = new Uint32Array(indices);
    const v = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
    let base = 0, at = 0;
    parts.forEach(({ geometry, matrix }) => {
      const p = geometry.attributes.position, n = geometry.attributes.normal, t = geometry.attributes.uv;
      normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(position, (base + i) * 3);
        v.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize().toArray(normal, (base + i) * 3);
        if (t) { uv[(base + i) * 2] = t.getX(i); uv[(base + i) * 2 + 1] = t.getY(i); }
      }
      const count = geometry.index ? geometry.index.count : p.count;
      for (let i = 0; i < count; i++) index[at++] = base + (geometry.index ? geometry.index.getX(i) : i);
      base += p.count;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }

  // Lambert shading is much cheaper than the standard material and looks the same on flat colors.
  function cheap(source) {
    return new THREE.MeshLambertMaterial({
      name: source.name, map: source.map, color: source.color, side: source.side,
      emissive: source.emissive, emissiveIntensity: source.emissiveIntensity
    });
  }

  function create() {
    const buckets = new Map();
    const materials = new Map();

    // Takes a placed object (not added to the scene) and remembers its meshes.
    function add(object, cast = true) {
      object.updateMatrixWorld(true);
      const cell = Math.floor(object.position.x / CELL) + "," + Math.floor(object.position.z / CELL);
      object.traverse(node => {
        if (!node.isMesh) return;
        const m = node.material;
        // Models from the same pack carry identical copies of one material.
        const look = [m.name, m.color.getHex(), m.map ? "map" : ""].join();
        if (!materials.has(look)) materials.set(look, cheap(m));
        const key = [look, cell, cast].join("|");
        if (!buckets.has(key)) buckets.set(key, { parts: [], material: materials.get(look), cast });
        buckets.get(key).parts.push({ geometry: node.geometry, matrix: node.matrixWorld.clone() });
      });
    }

    function build(group) {
      buckets.forEach(({ parts, material, cast }) => {
        const mesh = merge(parts, material);
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
      });
      buckets.clear();
    }

    return { add, build };
  }

  return { create, cheap };
})();
