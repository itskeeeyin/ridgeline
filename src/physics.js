import initJolt from 'jolt-physics'

const LAYER_STATIC = 0
const LAYER_MOVING = 1

export async function createPhysics() {
  const Jolt = await initJolt()
  const settings = new Jolt.JoltSettings()
  const objectFilter = new Jolt.ObjectLayerPairFilterTable(2)
  objectFilter.EnableCollision(LAYER_STATIC, LAYER_MOVING)
  objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING)
  const bpStatic = new Jolt.BroadPhaseLayer(0)
  const bpMoving = new Jolt.BroadPhaseLayer(1)
  const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(2, 2)
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_STATIC, bpStatic)
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, bpMoving)
  settings.mObjectLayerPairFilter = objectFilter
  settings.mBroadPhaseLayerInterface = bpInterface
  settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
    bpInterface,
    2,
    objectFilter,
    2,
  )
  const jolt = new Jolt.JoltInterface(settings)
  Jolt.destroy(settings)
  const system = jolt.GetPhysicsSystem()
  const bodies = system.GetBodyInterface()
  const gravity = new Jolt.Vec3(0, -9.81, 0)
  system.SetGravity(gravity)
  Jolt.destroy(gravity)

  const tmpPos = new Jolt.RVec3(0, 0, 0)
  const tmpRot = new Jolt.Quat(0, 0, 0, 1)
  const tmpVel = new Jolt.Vec3(0, 0, 0)
  const tmpForce = new Jolt.Vec3(0, 0, 0)

  const wrap = {
    Jolt,
    jolt,
    system,
    bodies,
    LAYER_STATIC,
    LAYER_MOVING,
    staticBodies: [],
    moving: [],
  }

  wrap.step = (dt = 1 / 60) => {
    jolt.Step(dt, 1)
  }

  wrap.addStaticMesh = (positions, indices) => {
    const triangles = new Jolt.TriangleList()
    const triCount = indices.length / 3
    triangles.resize(triCount)
    for (let i = 0; i < triCount; i++) {
      const t = triangles.at(i)
      for (let k = 0; k < 3; k++) {
        const vi = indices[i * 3 + k] * 3
        const v = t.get_mV(k)
        v.x = positions[vi]
        v.y = positions[vi + 1]
        v.z = positions[vi + 2]
      }
    }
    const materials = new Jolt.PhysicsMaterialList()
    const shapeSettings = new Jolt.MeshShapeSettings(triangles, materials)
    const shape = shapeSettings.Create().Get()
    Jolt.destroy(triangles)
    Jolt.destroy(materials)
    const creation = new Jolt.BodyCreationSettings(
      shape,
      new Jolt.RVec3(0, 0, 0),
      new Jolt.Quat(0, 0, 0, 1),
      Jolt.EMotionType_Static,
      LAYER_STATIC,
    )
    const body = bodies.CreateBody(creation)
    Jolt.destroy(creation)
    bodies.AddBody(body.GetID(), Jolt.EActivation_DontActivate)
    wrap.staticBodies.push(body)
    return body
  }

  wrap.addBox = (hx, hy, hz, x, y, z, motion = 'static') => {
    const shape = new Jolt.BoxShape(new Jolt.Vec3(hx, hy, hz), 0.04, null)
    const type = motion === 'dynamic' ? Jolt.EMotionType_Dynamic : motion === 'kinematic' ? Jolt.EMotionType_Kinematic : Jolt.EMotionType_Static
    const layer = motion === 'static' ? LAYER_STATIC : LAYER_MOVING
    const creation = new Jolt.BodyCreationSettings(shape, new Jolt.RVec3(x, y, z), new Jolt.Quat(0, 0, 0, 1), type, layer)
    if (motion !== 'static') {
      creation.mMotionQuality = Jolt.EMotionQuality_LinearCast
      creation.mRestitution = 0.18
      creation.mFriction = 0.7
      creation.mAllowSleeping = false
    }
    const body = bodies.CreateBody(creation)
    Jolt.destroy(creation)
    bodies.AddBody(body.GetID(), motion === 'static' ? Jolt.EActivation_DontActivate : Jolt.EActivation_Activate)
    if (motion === 'static') wrap.staticBodies.push(body)
    else wrap.moving.push(body)
    return body
  }

  wrap.addSphere = (radius, x, y, z) => {
    const shape = new Jolt.SphereShape(radius, null)
    const creation = new Jolt.BodyCreationSettings(
      shape,
      new Jolt.RVec3(x, y, z),
      new Jolt.Quat(0, 0, 0, 1),
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING,
    )
    creation.mMotionQuality = Jolt.EMotionQuality_LinearCast
    creation.mRestitution = 0.22
    creation.mFriction = 0.55
    creation.mLinearDamping = 0.08
    creation.mAngularDamping = 0.12
    creation.mAllowSleeping = false
    const body = bodies.CreateBody(creation)
    Jolt.destroy(creation)
    bodies.AddBody(body.GetID(), Jolt.EActivation_Activate)
    wrap.moving.push(body)
    return body
  }

  wrap.addCapsule = (half, radius, x, y, z) => {
    const shape = new Jolt.CapsuleShape(half, radius, null)
    const creation = new Jolt.BodyCreationSettings(
      shape,
      new Jolt.RVec3(x, y, z),
      new Jolt.Quat(0, 0, 0, 1),
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING,
    )
    creation.mMotionQuality = Jolt.EMotionQuality_LinearCast
    creation.mRestitution = 0.05
    creation.mFriction = 0.4
    creation.mAllowSleeping = false
    creation.mGravityFactor = 0
    const body = bodies.CreateBody(creation)
    Jolt.destroy(creation)
    bodies.AddBody(body.GetID(), Jolt.EActivation_Activate)
    wrap.moving.push(body)
    return body
  }

  wrap.read = (body) => {
    const p = body.GetPosition()
    const q = body.GetRotation()
    const v = body.GetLinearVelocity()
    return {
      x: p.GetX(),
      y: p.GetY(),
      z: p.GetZ(),
      qx: q.GetX(),
      qy: q.GetY(),
      qz: q.GetZ(),
      qw: q.GetW(),
      vx: v.GetX(),
      vy: v.GetY(),
      vz: v.GetZ(),
    }
  }

  wrap.writePose = (body, x, y, z, quat) => {
    tmpPos.Set(x, y, z)
    tmpRot.Set(quat.x, quat.y, quat.z, quat.w)
    bodies.SetPositionAndRotation(body.GetID(), tmpPos, tmpRot, Jolt.EActivation_Activate)
  }

  wrap.writeVel = (body, vx, vy, vz) => {
    tmpVel.Set(vx, vy, vz)
    bodies.SetLinearVelocity(body.GetID(), tmpVel)
  }

  wrap.addForce = (body, fx, fy, fz) => {
    tmpForce.Set(fx, fy, fz)
    bodies.AddForce(body.GetID(), tmpForce, Jolt.EActivation_Activate)
  }

  wrap.rayDown = (x, y, z, dist = 4000) => {
    const origin = new Jolt.RVec3(x, y, z)
    const direction = new Jolt.Vec3(0, -dist, 0)
    const ray = new Jolt.RRayCast(origin, direction)
    const raySettings = new Jolt.RayCastSettings()
    const collector = new Jolt.CastRayClosestHitCollisionCollector()
    const bpFilter = new Jolt.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), LAYER_MOVING)
    const objFilter = new Jolt.DefaultObjectLayerFilter(jolt.GetObjectLayerPairFilter(), LAYER_MOVING)
    const bodyFilter = new Jolt.BodyFilter()
    const shapeFilter = new Jolt.ShapeFilter()
    system.GetNarrowPhaseQuery().CastRay(ray, raySettings, collector, bpFilter, objFilter, bodyFilter, shapeFilter)
    let hitY = y - dist
    let hit = false
    if (collector.HadHit()) {
      hit = true
      hitY = y - collector.mHit.mFraction * dist
    }
    Jolt.destroy(origin)
    Jolt.destroy(direction)
    Jolt.destroy(ray)
    Jolt.destroy(collector)
    return { hit, y: hitY, clearance: y - hitY }
  }

  wrap.clearWorld = () => {
    for (const body of wrap.moving) {
      bodies.RemoveBody(body.GetID())
      bodies.DestroyBody(body.GetID())
    }
    for (const body of wrap.staticBodies) {
      bodies.RemoveBody(body.GetID())
      bodies.DestroyBody(body.GetID())
    }
    wrap.moving = []
    wrap.staticBodies = []
  }

  return wrap
}
