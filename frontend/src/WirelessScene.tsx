import {
  ContactShadows,
  Line,
  OrbitControls,
  RoundedBox,
} from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";

type SceneProps = {
  gapMm: number;
  offsetMm: number;
  tiltDeg: number;
  powerW: number;
};

const FLOOR_Y = -1.79;
const TRANSMITTER_CENTER_Y = FLOOR_Y + 0.21;
const COIL_TUBE_RADIUS = 0.033;

function makeBodyGeometry() {
  const profile = new THREE.Shape();
  profile.moveTo(-2.05, 0.06);
  profile.lineTo(1.82, 0.06);
  profile.quadraticCurveTo(2.02, 0.07, 2.04, 0.29);
  profile.lineTo(1.61, 0.42);
  profile.lineTo(1.04, 0.97);
  profile.quadraticCurveTo(0.91, 1.08, 0.69, 1.08);
  profile.lineTo(-0.74, 1.08);
  profile.quadraticCurveTo(-0.99, 1.07, -1.15, 0.88);
  profile.lineTo(-1.64, 0.52);
  profile.lineTo(-1.99, 0.39);
  profile.quadraticCurveTo(-2.1, 0.32, -2.05, 0.06);

  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: 1.55,
    bevelEnabled: true,
    bevelSegments: 5,
    bevelSize: 0.055,
    bevelThickness: 0.055,
    curveSegments: 16,
  });
  geometry.translate(0, 0, -0.775);
  geometry.computeVertexNormals();
  return geometry;
}

function CoilPack({
  y,
  color,
  offset = 0,
  tilt = 0,
  scale = 1,
  seeThrough = false,
}: {
  y: number;
  color: string;
  offset?: number;
  tilt?: number;
  scale?: number;
  seeThrough?: boolean;
}) {
  return (
    <group
      position={[0, y, offset]}
      rotation={[Math.PI / 2, 0, (tilt * Math.PI) / 180]}
      scale={scale}
    >
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.038]}>
        <cylinderGeometry args={[0.77, 0.77, 0.024, 64]} />
        <meshStandardMaterial
          color={color === "#bd6d36" ? "#303b42" : "#59666e"}
          metalness={0.42}
          roughness={0.55}
          transparent={seeThrough}
          opacity={seeThrough ? 0.28 : 1}
          depthWrite={!seeThrough}
        />
      </mesh>
      {[0.7, 0.53, 0.36].map((radius) => (
        <mesh key={radius}>
          <torusGeometry args={[radius, 0.033, 10, 96]} />
          <meshStandardMaterial
            color={color}
            metalness={color === "#bd6d36" ? 0.58 : 0.5}
            roughness={0.34}
            emissive={color}
            emissiveIntensity={color === "#bd6d36" ? 1.25 : 0.42}
            toneMapped={color !== "#bd6d36"}
          />
        </mesh>
      ))}
    </group>
  );
}

function Wheel({ x, z }: { x: number; z: number }) {
  const face = Math.sign(z);
  return (
    <group position={[x, -0.22, z]} rotation={[Math.PI / 2, 0, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.35, 0.35, 0.2, 64]} />
        <meshStandardMaterial
          color="#20282e"
          metalness={0.04}
          roughness={0.83}
        />
      </mesh>
      <mesh position={[0, face * 0.101, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.022, 48]} />
        <meshStandardMaterial
          color="#aebbc3"
          metalness={0.82}
          roughness={0.25}
        />
      </mesh>
      <mesh position={[0, face * 0.115, 0]}>
        <cylinderGeometry args={[0.177, 0.177, 0.012, 40]} />
        <meshStandardMaterial
          color="#52616c"
          metalness={0.65}
          roughness={0.38}
        />
      </mesh>
      {Array.from({ length: 6 }, (_, index) => {
        const angle = (index * Math.PI) / 3;
        return (
          <mesh
            key={index}
            position={[
              Math.cos(angle) * 0.104,
              face * 0.12,
              Math.sin(angle) * 0.104,
            ]}
            rotation={[0, angle, 0]}
          >
            <boxGeometry args={[0.2, 0.018, 0.036]} />
            <meshStandardMaterial
              color="#dce4e8"
              metalness={0.78}
              roughness={0.25}
            />
          </mesh>
        );
      })}
      <mesh position={[0, face * 0.13, 0]}>
        <cylinderGeometry args={[0.068, 0.068, 0.022, 32]} />
        <meshStandardMaterial
          color="#82929c"
          metalness={0.8}
          roughness={0.23}
        />
      </mesh>
    </group>
  );
}

function ChargingPad({ seeThrough = false }: { seeThrough?: boolean }) {
  return (
    <>
      <mesh
        position={[0, FLOOR_Y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[40, 30]} />
        <meshStandardMaterial color="#343e46" roughness={0.94} />
      </mesh>
      {[-3.4, 3.4].map((z) => (
        <mesh key={z} position={[0, FLOOR_Y + 0.006, z]}>
          <boxGeometry args={[24, 0.012, 0.035]} />
          <meshStandardMaterial
            color="#d9e1e4"
            emissive="#a5b6be"
            emissiveIntensity={0.06}
          />
        </mesh>
      ))}
      <RoundedBox
        args={[4.15, 0.14, 2.62]}
        radius={0.1}
        smoothness={5}
        position={[0, FLOOR_Y + 0.07, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#242d34"
          metalness={0.38}
          roughness={0.48}
        />
      </RoundedBox>
      <RoundedBox
        args={[3.78, 0.018, 2.3]}
        radius={0.055}
        smoothness={4}
        position={[0, FLOOR_Y + 0.16, 0]}
      >
        <meshStandardMaterial
          color="#3c484f"
          metalness={0.3}
          roughness={0.42}
        />
      </RoundedBox>
      <mesh position={[0, FLOOR_Y + 0.153, 0]}>
        <boxGeometry args={[3.9, 0.012, 2.42]} />
        <meshStandardMaterial
          color="#99aab3"
          metalness={0.52}
          roughness={0.39}
        />
      </mesh>
      <CoilPack
        y={TRANSMITTER_CENTER_Y}
        color="#bd6d36"
        scale={1.28}
        seeThrough={seeThrough}
      />
      <mesh position={[0, FLOOR_Y + 0.018, 0]}>
        <boxGeometry args={[3.86, 0.028, 2.34]} />
        <meshStandardMaterial color="#171e23" roughness={0.62} />
      </mesh>
      <Line
        points={[
          [-1.91, FLOOR_Y + 0.012, -1.15],
          [1.91, FLOOR_Y + 0.012, -1.15],
          [1.91, FLOOR_Y + 0.012, 1.15],
          [-1.91, FLOOR_Y + 0.012, 1.15],
          [-1.91, FLOOR_Y + 0.012, -1.15],
        ]}
        color="#58a7bb"
        lineWidth={1}
        transparent
        opacity={0.65}
      />
    </>
  );
}

function EnergyFlow({
  lowerY,
  upperY,
  offsetMm,
  powerW,
}: {
  lowerY: number;
  upperY: number;
  offsetMm: number;
  powerW: number;
}) {
  const particles = useRef<Array<THREE.Mesh | null>>([]);
  const particleCount = THREE.MathUtils.clamp(Math.round(powerW / 85), 2, 12);
  const lateralOffset = THREE.MathUtils.clamp(offsetMm / 1000, -0.8, 0.8);
  const fieldLines = useMemo(
    () =>
      Array.from({ length: 5 }, (_, lineIndex) =>
        Array.from({ length: 24 }, (_, pointIndex) => {
          const t = pointIndex / 23;
          const side = lineIndex - 2;
          const z =
            lateralOffset * (1 - t) +
            side * (0.055 + Math.sin(t * Math.PI) * 0.11);
          const x = Math.sin(t * Math.PI) * side * 0.12;
          return new THREE.Vector3(x, lowerY + (upperY - lowerY) * t, z);
        }),
      ),
    [lowerY, upperY, lateralOffset],
  );

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    for (let index = 0; index < particleCount; index += 1) {
      const particle = particles.current[index];
      if (!particle) continue;
      const progress = (time * (0.3 + powerW / 3000) + index / particleCount) % 1;
      const wave = Math.sin(progress * Math.PI * 2 + index) * 0.035;
      particle.position.set(
        wave,
        lowerY + (upperY - lowerY) * progress,
        lateralOffset * (1 - progress) + Math.cos(index + time * 2) * 0.08,
      );
      particle.scale.setScalar(
        0.72 + 0.28 * Math.sin(progress * Math.PI * 2),
      );
    }
  });

  return (
    <>
      {fieldLines.map((points, index) => (
        <Line
          key={index}
          points={points}
          color="#53d7e8"
          lineWidth={1.1}
          transparent
          opacity={0.24}
        />
      ))}
      {Array.from({ length: particleCount }, (_, index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            particles.current[index] = mesh;
          }}
        >
          <sphereGeometry args={[0.026, 12, 12]} />
          <meshStandardMaterial
            color="#b4fbff"
            emissive="#31d5ed"
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      ))}
    </>
  );
}

function ControlCabinet() {
  return (
    <group position={[-2.8, -1.17, 0]}>
      <RoundedBox
        args={[0.72, 1.18, 0.78]}
        radius={0.07}
        smoothness={4}
        castShadow
      >
        <meshStandardMaterial
          color="#c5cdd1"
          metalness={0.25}
          roughness={0.48}
        />
      </RoundedBox>
      <mesh position={[0, 0.12, 0.401]}>
        <boxGeometry args={[0.5, 0.54, 0.024]} />
        <meshStandardMaterial color="#273942" metalness={0.32} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.16, 0.417]}>
        <boxGeometry args={[0.33, 0.2, 0.012]} />
        <meshStandardMaterial
          color="#8fe0dc"
          emissive="#3bbeb5"
          emissiveIntensity={0.45}
          roughness={0.35}
        />
      </mesh>
      {[-0.18, 0, 0.18].map((x) => (
        <mesh key={x} position={[x, -0.13, 0.418]}>
          <boxGeometry args={[0.025, 0.14, 0.016]} />
          <meshStandardMaterial color="#83949d" metalness={0.65} />
        </mesh>
      ))}
      <mesh position={[0.19, 0.47, 0.1]}>
        <boxGeometry args={[0.14, 0.05, 0.05]} />
        <meshStandardMaterial
          color="#72d5a5"
          emissive="#4acb8b"
          emissiveIntensity={0.8}
        />
      </mesh>
    </group>
  );
}

function Vehicle({
  gapMm,
  offsetMm,
  tiltDeg,
  powerW,
  showChassis,
}: SceneProps & { showChassis: boolean }) {
  const bodyGeometry = useMemo(makeBodyGeometry, []);
  const gap = THREE.MathUtils.clamp(gapMm / 1000, 0.06, 0.8);
  const offset = THREE.MathUtils.clamp(offsetMm / 1000, -0.8, 0.8);
  const tilt = THREE.MathUtils.clamp(tiltDeg, -45, 45);
  const receiverCenterY =
    TRANSMITTER_CENTER_Y + gap + COIL_TUBE_RADIUS * 2;
  const carY = receiverCenterY + 0.18;
  const receiverBottomY = receiverCenterY - COIL_TUBE_RADIUS;
  const transmitterTopY = TRANSMITTER_CENTER_Y + COIL_TUBE_RADIUS;

  return (
    <>
      <group position={[0, carY, 0]}>
        <group visible={!showChassis}>
          <mesh geometry={bodyGeometry} castShadow receiveShadow>
            <meshPhysicalMaterial
              color="#718b9b"
              metalness={0.62}
              roughness={0.24}
              clearcoat={0.8}
              clearcoatRoughness={0.2}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, 0, side * 0.782]}>
              <mesh
                position={[-0.59, 0.755, side * 0.085]}
                rotation={[0, 0, -0.16]}
              >
                <boxGeometry args={[0.87, 0.42, 0.024]} />
                <meshPhysicalMaterial
                  color="#132c3b"
                  metalness={0.42}
                  roughness={0.12}
                  clearcoat={0.9}
                />
              </mesh>
              <mesh
                position={[0.43, 0.755, side * 0.085]}
                rotation={[0, 0, 0.18]}
              >
                <boxGeometry args={[0.92, 0.42, 0.024]} />
                <meshPhysicalMaterial
                  color="#102736"
                  metalness={0.42}
                  roughness={0.12}
                  clearcoat={0.9}
                />
              </mesh>
              <mesh position={[-0.075, 0.75, side * 0.09]}>
                <boxGeometry args={[0.035, 0.47, 0.04]} />
                <meshStandardMaterial
                  color="#91a2ab"
                  metalness={0.7}
                  roughness={0.29}
                />
              </mesh>
              <Line
                points={[
                  [-1.64, 0.31, side * 0.085],
                  [1.58, 0.31, side * 0.085],
                ]}
                color="#a9bac2"
                lineWidth={1}
              />
              {[-0.65, 0.7].map((x) => (
                <mesh
                  key={x}
                  position={[x, 0.25, side * 0.085]}
                  rotation={[0, 0, Math.PI / 2]}
                >
                  <boxGeometry args={[0.14, 0.025, 0.025]} />
                  <meshStandardMaterial
                    color="#d6e0e5"
                    metalness={0.72}
                    roughness={0.24}
                  />
                </mesh>
              ))}
              <mesh position={[1.01, 0.7, side * 0.13]}>
                <boxGeometry args={[0.25, 0.09, 0.18]} />
                <meshStandardMaterial
                  color="#536773"
                  metalness={0.58}
                  roughness={0.23}
                />
              </mesh>
              <mesh position={[1.03, 0.72, side * 0.21]}>
                <boxGeometry args={[0.14, 0.065, 0.02]} />
                <meshPhysicalMaterial
                  color="#254152"
                  metalness={0.45}
                  roughness={0.16}
                />
              </mesh>
              {[-1.28, 1.28].map((x) => (
                <mesh
                  key={x}
                  position={[x, -0.22, side * 0.04]}
                >
                  <torusGeometry args={[0.315, 0.025, 10, 56, Math.PI]} />
                  <meshStandardMaterial
                    color="#46545d"
                    metalness={0.56}
                    roughness={0.38}
                  />
                </mesh>
              ))}
            </group>
          ))}
          <mesh position={[1.32, 0.7, 0]} rotation={[0, 0, -0.77]}>
            <boxGeometry args={[0.82, 0.035, 1.3]} />
            <meshPhysicalMaterial
              color="#203744"
              metalness={0.42}
              roughness={0.14}
              clearcoat={0.95}
            />
          </mesh>
          <mesh position={[-1.4, 0.7, 0]} rotation={[0, 0, 0.63]}>
            <boxGeometry args={[0.64, 0.035, 1.28]} />
            <meshPhysicalMaterial
              color="#29404d"
              metalness={0.38}
              roughness={0.17}
              clearcoat={0.88}
            />
          </mesh>
          <mesh position={[-0.03, 1.09, 0]} castShadow>
            <boxGeometry args={[1.34, 0.035, 1.38]} />
            <meshPhysicalMaterial
              color="#718795"
              metalness={0.58}
              roughness={0.25}
              clearcoat={0.75}
            />
          </mesh>
          {[-0.52, 0.52].map((z) => (
            <mesh key={z} position={[2.01, 0.34, z]}>
              <boxGeometry args={[0.035, 0.095, 0.25]} />
              <meshStandardMaterial
                color="#e5f7ff"
                emissive="#8bdcff"
                emissiveIntensity={1.1}
                toneMapped={false}
              />
            </mesh>
          ))}
          <mesh position={[2.04, 0.2, 0]}>
            <boxGeometry args={[0.05, 0.13, 0.86]} />
            <meshStandardMaterial color="#43545e" metalness={0.4} />
          </mesh>
          <mesh position={[-2.02, 0.25, 0]}>
            <boxGeometry args={[0.035, 0.1, 0.5]} />
            <meshStandardMaterial
              color="#a94945"
              emissive="#8b2f2c"
              emissiveIntensity={0.45}
            />
          </mesh>
        </group>

        <RoundedBox
          args={[2.16, 0.18, 1.35]}
          radius={0.09}
          smoothness={4}
          position={[0, -0.09, 0]}
          castShadow
          visible={!showChassis}
        >
          <meshStandardMaterial
            color={showChassis ? "#697780" : "#4c5a63"}
            metalness={0.42}
            roughness={0.48}
          />
        </RoundedBox>
        {[-0.58, 0.58].map((z) => (
          <mesh key={z} position={[0, -0.17, z]} castShadow>
            <boxGeometry args={[3.35, 0.09, 0.09]} />
            <meshStandardMaterial
              color="#9aa7ad"
              metalness={0.72}
              roughness={0.36}
            />
          </mesh>
        ))}
        {[-1.25, 1.25].map((x) => (
          <mesh key={x} position={[x, -0.17, 0]}>
            <boxGeometry args={[0.12, 0.12, 1.18]} />
            <meshStandardMaterial
              color="#75848d"
              metalness={0.66}
              roughness={0.38}
            />
          </mesh>
        ))}
        {[-1.28, 1.28].flatMap((x) =>
          [-0.79, 0.79].map((z) => (
            <Wheel key={`${x}-${z}`} x={x} z={z} />
          )),
        )}
        <CoilPack
          y={-0.18}
          color="#59d3e2"
          offset={offset}
          tilt={tilt}
          scale={0.9}
          seeThrough={showChassis}
        />
      </group>

      <EnergyFlow
        lowerY={transmitterTopY}
        upperY={receiverBottomY}
        offsetMm={offsetMm}
        powerW={powerW}
      />
      <Line
        points={[
          [1.35, transmitterTopY, -1.06],
          [1.35, receiverBottomY, -1.06],
        ]}
        color="#a9e3eb"
        lineWidth={1.5}
        dashed
        dashSize={0.07}
        gapSize={0.04}
      />
      <Line
        points={[
          [1.27, transmitterTopY, -1.06],
          [1.43, transmitterTopY, -1.06],
        ]}
        color="#a9e3eb"
        lineWidth={1.5}
      />
      <Line
        points={[
          [1.27, receiverBottomY, -1.06],
          [1.43, receiverBottomY, -1.06],
        ]}
        color="#a9e3eb"
        lineWidth={1.5}
      />
    </>
  );
}

export default function WirelessScene(props: SceneProps) {
  const [showChassis, setShowChassis] = useState(false);
  const powerW = Math.max(0, props.powerW);

  return (
    <div className="scene-viewport">
      <div className="scene-overlay">
        <span className="scene-view-tag">LIVE 3D · USER-ADJUSTABLE SCENE</span>
        <span><i className="scene-key primary" /> Ground transmitter</span>
        <span><i className="scene-key receiver" /> Vehicle receiver</span>
        <span className="scene-view-tag">FIELD ANIMATION · ILLUSTRATIVE</span>
      </div>
      <div className="scene-mode-controls" role="group" aria-label="Vehicle view">
        <button
          type="button"
          className={!showChassis ? "active" : ""}
          aria-pressed={!showChassis}
          onClick={() => setShowChassis(false)}
        >
          Exterior
        </button>
        <button
          type="button"
          className={showChassis ? "active" : ""}
          aria-pressed={showChassis}
          onClick={() => setShowChassis(true)}
        >
          Chassis detail
        </button>
      </div>
      <div className="scene-dimension">
        {props.gapMm} mm coil gap · {Math.round(powerW)} W model
      </div>
      <Canvas
        className="scene-canvas"
        shadows
        camera={{
          position: showChassis ? [4.1, 0.3, 6.4] : [5.2, 2.05, 6.8],
          fov: 41,
        }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#aebdc6"]} />
        <fog attach="fog" args={["#aebdc6", 13, 28]} />
        <ambientLight intensity={0.72} />
        <hemisphereLight args={["#f2f8fc", "#39434a", 1.05]} />
        <directionalLight
          position={[4, 8, 5]}
          intensity={2.35}
          castShadow
          shadow-mapSize-width={1536}
          shadow-mapSize-height={1536}
        />
        <directionalLight
          position={[-4, 3, -4]}
          intensity={1.1}
          color="#b4d4e4"
        />
        <pointLight
          position={[0, -0.8, 0]}
          color="#2bc9e0"
          intensity={powerW > 0 ? 1.6 : 0}
          distance={3.5}
        />
        <ChargingPad seeThrough={showChassis} />
        <Vehicle {...props} powerW={powerW} showChassis={showChassis} />
        <ControlCabinet />
        <ContactShadows
          position={[0, FLOOR_Y + 0.012, 0]}
          opacity={0.34}
          scale={10}
          blur={2.4}
          far={3.4}
          resolution={384}
          color="#151b20"
        />
        <OrbitControls
          makeDefault
          target={showChassis ? [0, -1.32, 0] : [0, -0.77, 0]}
          enableDamping
          dampingFactor={0.08}
          minDistance={4.5}
          maxDistance={12}
          maxPolarAngle={Math.PI * 0.49}
        />
      </Canvas>
    </div>
  );
}
