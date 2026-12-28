/**
 * The page curl, as a shader over a picture of the page (SkSL, drawn by Skia).
 *
 * The paper lies flat left of a line and is wound once round a cylinder
 * there, so that its far part comes back over the page with its back up.
 * `edge` says where the paper's right edge is seen: at the page's width the
 * page lies flat, at minus the width it is turned away whole. The line is
 * turned by `tilt` about the edge at the finger's height `fy`.
 *
 * Where the paper is gone the shader is see-through, apart from the shadow
 * the lifted paper casts: the next page is the view beneath.
 */
export const CURL_SHADER = `
uniform shader image;
uniform vec2 size;
uniform float edge;
uniform float tilt;
uniform float fy;
uniform float radius;
uniform vec4 paper;

const float PI = 3.14159265;

float outside(vec2 p) {
  vec2 d = max(max(-p, p - size), vec2(0.0));
  return max(d.x, d.y);
}

float cover(vec2 p) {
  return 1.0 - smoothstep(0.0, 1.0, outside(p));
}

vec4 front(vec2 p) {
  vec4 c = image.eval(p);
  return vec4(c.rgb + paper.rgb * (1.0 - c.a), 1.0);
}

vec4 back(vec2 p) {
  return vec4(mix(front(p).rgb, paper.rgb, 0.86), 1.0);
}

vec4 main(vec2 xy) {
  float pull = max(size.x - edge, 0.0);
  float lift = clamp(pull / (4.0 * radius), 0.0, 1.0);
  float r = max(radius * lift, 0.01);
  vec2 n = vec2(cos(tilt), sin(tilt));
  vec2 grip = vec2(size.x, fy);
  float t = dot(xy - grip, n) + 0.5 * (pull / n.x + PI * r);
  float reach = 2.5 * radius;
  float dark = 0.32 * lift;

  if (t > r) {
    // Past the curl: the page beneath, in the shadow of the lifted paper.
    return vec4(0.0, 0.0, 0.0, dark * (1.0 - smoothstep(0.0, reach, t - r)));
  }

  vec4 color = vec4(0.0);
  float turn;
  float light = 1.0;
  if (t < 0.0) {
    color = front(xy) * cover(xy);
    turn = PI * r - t;
  } else {
    float angle = asin(clamp(t / r, 0.0, 1.0));
    vec2 p = xy + n * (r * angle - t);
    // The paper darkens as it turns away from the eye.
    color = vec4(front(p).rgb * (1.0 - 0.22 * (t / r) * (t / r)), 1.0) * cover(p);
    turn = r * (PI - angle);
    light = 0.84 + 0.16 * cos(angle);
  }
  // The paper that has come over, back up, and its shadow on what lies beneath.
  vec2 over = xy + n * (turn - t);
  float covered = cover(over);
  float shade = dark * (1.0 - smoothstep(0.0, reach, outside(over))) * (1.0 - covered);
  color = vec4(color.rgb * (1.0 - shade), shade + color.a * (1.0 - shade));
  vec4 flap = back(over);
  flap.rgb *= light;
  return flap * covered + color * (1.0 - covered);
}
`;
