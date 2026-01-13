export interface Point {
    x: number;
    y: number;
}

export interface DimensionLine {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    offset: number; // Offset from the measured element
}

export interface Label {
    x: number;
    y: number;
    text: string;
    size?: number;
}

export interface ElevationData {
    settings: {
        style: 'shed' | 'gable' | 'hip' | 'flat' | 'irimoya';
        rise: number; // Base height (wall height)
        run: number; // Slope height (roof peak additional height)
        shedDirection?: 'up' | 'down' | 'left' | 'right';
        overhang?: number;
        hasChidori?: boolean;
    };
    polygon: Point[];
}

export class ElevationGenerator {
    public static readonly ROOF_THICKNESS = 150; // Visual thickness of roof slab

    /**
     * Generates line drawing paths for different elevations
     */
    static generateElevationPaths(data: ElevationData, view: 'front' | 'back' | 'left' | 'right' | 'top') {
        const { style, rise, run, shedDirection, overhang = 400, hasChidori } = data.settings;
        // Convert polygon from meters (3D grid units) to millimeters to match rise/run
        const polygon = data.polygon.map(p => ({ x: p.x * 1000, y: p.y * 1000 }));

        // Simplify for Demo: Assuming rectangular bounds for projection
        // Real implementation would project points onto the view plane
        const bounds = this.getBounds(polygon);
        const width = bounds.maxX - bounds.minX;
        const depth = bounds.maxY - bounds.minY;

        // Calculate heights in mm (visual scale)
        // 2D drawing usually fits in canvas, so we might need scaling
        // Let's return logical coordinates in mm, let the viewer handle scaling

        const lines: { x1: number, y1: number, x2: number, y2: number, type: 'outline' | 'detail' | 'hidden' }[] = [];
        const dimensions: DimensionLine[] = [];
        const labels: Label[] = [];

        // Base Box (House Walls)
        // For elevation, X is horizontal, Y is vertical (height)

        let viewWidth = 0;
        let groundY = 0;
        let wallHeight = rise; // "Rise" from the 3D page input seems to be used as Base Height in 3D logic
        // Wait, in 3D page: 
        // riseHeight = riseValue (Base Height)
        // runHeight = runValue (Slope Height)
        const roofHeight = run;

        // Map View to Dimensions
        switch (view) {
            case 'front': // South (usually looking 'up' or from bottom) - Width is X-axis
            case 'back':  // North - Width is X-axis
                viewWidth = width;
                break;
            case 'left':  // West - Width is Y-axis (depth)
            case 'right': // East - Width is Y-axis (depth)
                viewWidth = depth;
                break;
            case 'top':
                viewWidth = width;
                break;
        }

        if (view === 'top') {
            // Top View - Plan View
            this.generateTopView(lines, width, depth, style, overhang, hasChidori, shedDirection, polygon);

            // Dimensions for Top View
            // Horizontal (Width)
            dimensions.push({ x1: 0, y1: depth, x2: width, y2: depth, offset: 1000 });
            labels.push({ x: width / 2, y: depth + 1000 + 550, text: `${Math.round(width)}mm` });

            // Vertical (Depth)
            dimensions.push({ x1: width, y1: 0, x2: width, y2: depth, offset: 1000 }); // Draw on right
            // We need a way to render vertical dimension texts in viewer or add label here
            // For simplicity, horizontal label?
            labels.push({ x: width + 2000 + 350, y: depth / 2, text: `${Math.round(depth)}mm` }); // Viewer might cut this off if not careful with canvas size

            return { lines, dimensions, labels, width: width, height: depth };
        }

        // Calculate wall dimensions (subtract overhang from each side)
        const wallWidth = viewWidth - (2 * overhang);
        const wallOffset = overhang; // Walls start at overhang offset

        // 1. Draw Ground Line (full width with overhang)
        lines.push({ x1: -viewWidth * 0.1, y1: groundY, x2: viewWidth * 1.1, y2: groundY, type: 'outline' });

        // 2. Draw Main Walls (Rectangle) - walls are inset by overhang
        // Shed draws its own custom walls due to slope.
        if (style !== 'shed') {
            lines.push({ x1: wallOffset, y1: groundY, x2: wallOffset, y2: wallHeight, type: 'outline' }); // Left Wall
            lines.push({ x1: wallOffset + wallWidth, y1: groundY, x2: wallOffset + wallWidth, y2: wallHeight, type: 'outline' }); // Right Wall
            lines.push({ x1: wallOffset, y1: groundY, x2: wallOffset + wallWidth, y2: groundY, type: 'outline' }); // Bottom
            lines.push({ x1: wallOffset, y1: wallHeight, x2: wallOffset + wallWidth, y2: wallHeight, type: 'detail' }); // Top of wall / Eave line
        }

        // 3. Draw Roof based on Style
        if (style === 'shed') {
            this.generateShedRoof(lines, wallWidth, wallHeight, roofHeight, shedDirection || 'up', view, overhang, wallOffset);
        } else if (style === 'gable') {
            this.generateGableRoof(lines, wallWidth, wallHeight, roofHeight, view, overhang, wallOffset);
            if (hasChidori) this.drawChidori(lines, wallWidth, wallHeight, roofHeight, view, overhang, wallOffset, style);
        } else if (style === 'hip') {
            // Hip roof has sloped surfaces on ALL sides (not just front/back like Gable)
            // Ridge direction depends on building shape
            this.generateHipRoof(lines, wallWidth, wallHeight, roofHeight, view, width, depth, overhang, wallOffset);
            if (hasChidori) this.drawChidori(lines, wallWidth, wallHeight, roofHeight, view, overhang, wallOffset, style);
        } else if (style === 'irimoya') {
            // Irimoya (Hip-and-Gable)
            this.generateIrimoyaRoof(lines, wallWidth, wallHeight, roofHeight, view, width, depth, overhang, wallOffset);
            if (hasChidori) this.drawChidori(lines, wallWidth, wallHeight, roofHeight, view, overhang, wallOffset, style);
        } else if (style === 'flat') {
            // Flat roof - simple rectangular box on top
            this.generateFlatRoof(lines, wallWidth, wallHeight, roofHeight, overhang, wallOffset);
        }

        // Construction lines for visualize Run/Rise
        // 1. Rise Level (Base Line) - dashed
        lines.push({ x1: -viewWidth * 0.1, y1: wallHeight, x2: viewWidth * 1.1, y2: wallHeight, type: 'hidden' });

        // // 2. Run Box (Bounding Box of the roof part) - dashed
        lines.push({ x1: 0, y1: wallHeight, x2: 0, y2: wallHeight + roofHeight, type: 'hidden' });
        lines.push({ x1: viewWidth, y1: wallHeight, x2: viewWidth, y2: wallHeight + roofHeight, type: 'hidden' });
        lines.push({ x1: 0, y1: wallHeight + roofHeight, x2: viewWidth, y2: wallHeight + roofHeight, type: 'hidden' });

        // ═══════════════════════════════════════════════════════════════
        // 4. OVERHANG DIMENSION LINES & LABELS
        // Creates horizontal dimension lines below ground showing the 
        // distance the roof extends beyond the walls on each side
        // ═══════════════════════════════════════════════════════════════
        const dimensionOffset = -500; // Position below ground line (negative Y)

        // Left overhang dimension
        if (overhang > 0) {
            dimensions.push({
                x1: 0,
                y1: groundY,
                x2: wallOffset,
                y2: groundY,
                offset: dimensionOffset
            });

            labels.push({
                x: wallOffset / 2,
                y: groundY + dimensionOffset - 500,
                text: `${overhang}mm`,
                size: 200
            });

            // Right overhang dimension
            dimensions.push({
                x1: wallOffset + wallWidth,
                y1: groundY,
                x2: viewWidth,
                y2: groundY,
                offset: dimensionOffset
            });

            labels.push({
                x: wallOffset + wallWidth + (overhang / 2),
                y: groundY + dimensionOffset - 500,
                text: `${overhang}mm`,
                size: 200
            });
        }

        return { lines, dimensions, labels, width: viewWidth, height: wallHeight + roofHeight };
    }

    private static getBounds(polygon: Point[]) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        polygon.forEach(p => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        });
        return { minX, maxX, minY, maxY };
    }

    /**
     * Draws Chidori Hafu on the roof.
     */
    private static drawChidori(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, overhang: number, wallOffset: number, style: string) {
        // Only visible on Back View (MinY face) or Side Views (profile)
        // Main Slope Calc
        const mainHalfSpan = wallWidth / 2;
        const mainSlope = roofH / mainHalfSpan;

        // Chidori Params
        const chidoriWidth = wallWidth * 0.3;

        // Chidori Height (Slope Matching)
        let chidoriHeight = mainSlope * (chidoriWidth / 2);

        // Height Constraint
        // In 3D: distFromEaves = length * 0.2, where length is the building depth (Y-axis)
        // In Back elevation view: we're looking at the face, so 'length' corresponds to wallWidth
        // mainMaxDist = wallWidth / 2 (from eave to ridge)
        // distFromEaves = wallWidth * 0.2 (20% of total width from minY eave)
        const posRatio = 0.2;
        const distFromEaves = wallWidth * posRatio; // 20% of total width
        const heightAtPos = distFromEaves * mainSlope; // Height at that position on the slope
        const baseZ = wallBaseH + heightAtPos;

        const idealTopZ = baseZ + chidoriHeight;
        const maxTopZ = (wallBaseH + roofH) - (roofH * 0.15);

        if (idealTopZ > maxTopZ) {
            const availableH = maxTopZ - baseZ;
            chidoriHeight = Math.max(0, availableH);
        }
        const finalChidoriHalfWidth = chidoriHeight / mainSlope;
        const cx = wallOffset + wallWidth / 2;

        if (view === 'back') { // Looking at MinY (Back Face)
            // Draw Front Face of Chidori (Triangle)
            const tipX = cx;
            const tipY = baseZ + chidoriHeight;
            const leftX = cx - finalChidoriHalfWidth;
            const rightX = cx + finalChidoriHalfWidth;
            const baseY = baseZ;

            // Triangle
            // Left Slope
            lines.push({ x1: leftX, y1: baseY, x2: tipX, y2: tipY, type: 'outline' });
            // Right Slope
            lines.push({ x1: rightX, y1: baseY, x2: tipX, y2: tipY, type: 'outline' });

            // Inner Decoration (Gegyo / Hafu offset)
            const gegyoSize = finalChidoriHalfWidth * 0.3;
            const gx = tipX;
            const gy = tipY - gegyoSize;
            const gSize = gegyoSize / 2;

            // Diamond shape
            lines.push({ x1: gx, y1: gy + gSize, x2: gx - gSize / 2, y2: gy, type: 'detail' });
            lines.push({ x1: gx - gSize / 2, y1: gy, x2: gx, y2: gy - gSize, type: 'detail' });
            lines.push({ x1: gx, y1: gy - gSize, x2: gx + gSize / 2, y2: gy, type: 'detail' });
            lines.push({ x1: gx + gSize / 2, y1: gy, x2: gx, y2: gy + gSize, type: 'detail' });

        } else if (view === 'left' || view === 'right') {
            // Side View Profile
            const depthSpan = wallWidth; // This is the run length for slope calcs in side view
            const ratio = 0.2;

            let cxPos = 0;
            let projectOut = false;

            if (style === 'gable') {
                // For Gable, Chidori is on the Back Wall (Vertical).
                // It projects OUTWARDS from the wall.
                projectOut = true;
                if (view === 'left') {
                    // Looking West. Back is Left (North).
                    cxPos = wallOffset; // On the wall line
                } else {
                    // Looking East. Back is Right (North).
                    cxPos = wallOffset + depthSpan; // On the right wall line
                }
            } else {
                if (view === 'left') {
                    cxPos = wallOffset + depthSpan * ratio;
                } else {
                    cxPos = wallOffset + depthSpan * (1 - ratio);
                }
            }

            const slopeRatio = 0.2 / 0.5; // 0.4
            const baseZ = wallBaseH + roofH * slopeRatio;
            const tipZ = baseZ + chidoriHeight;

            const layoutWidth = finalChidoriHalfWidth;

            if (view === 'left') {
                let rStart = cxPos;
                let rEnd = cxPos + layoutWidth;
                if (projectOut && style === 'gable') {
                    // Projects Left (Negative X)
                    rStart = cxPos;
                    rEnd = cxPos - layoutWidth;

                    // Draw Profile Extruding Left
                    // Face is at x = rEnd. Wall is at x = rStart.
                    const xFace = rEnd;
                    const xWall = rStart;

                    // Face (Vertical)
                    lines.push({ x1: xFace, y1: baseZ, x2: xFace, y2: tipZ, type: 'outline' });
                    // Ridge
                    lines.push({ x1: xFace, y1: tipZ, x2: xWall, y2: tipZ, type: 'outline' });
                    // Bottom Return
                    lines.push({ x1: xFace, y1: baseZ, x2: xWall, y2: baseZ, type: 'outline' });
                } else {
                    // Normal Slope Profile
                    // Front Face (Vertical drop to slope)
                    lines.push({ x1: rStart, y1: baseZ, x2: rStart, y2: tipZ, type: 'outline' });
                    // Ridge
                    lines.push({ x1: rStart, y1: tipZ, x2: rEnd, y2: tipZ, type: 'outline' });
                }
            } else {
                // Right View (Looking West)
                let rStart = cxPos;
                let rEnd = cxPos - layoutWidth;
                if (projectOut && style === 'gable') {
                    // Projects Right (Positive X)
                    rStart = cxPos + layoutWidth; // Face X
                    rEnd = cxPos; // Wall X (Intersection)

                    // Face (Vertical)
                    lines.push({ x1: rStart, y1: baseZ, x2: rStart, y2: tipZ, type: 'outline' });
                    // Ridge
                    lines.push({ x1: rStart, y1: tipZ, x2: rEnd, y2: tipZ, type: 'outline' });
                    // Bottom Return
                    lines.push({ x1: rStart, y1: baseZ, x2: rEnd, y2: baseZ, type: 'outline' });
                } else {
                    // Normal Slope Profile
                    // Front Face
                    lines.push({ x1: rStart, y1: baseZ, x2: rStart, y2: tipZ, type: 'outline' });
                    // Ridge
                    lines.push({ x1: rStart, y1: tipZ, x2: rEnd, y2: tipZ, type: 'outline' });
                }
            }
        }
    }

    private static generateShedRoof(
        lines: any[],
        wallWidth: number,
        wallBaseH: number,
        roofH: number,
        direction: string,
        view: string,
        overhang: number = 0,
        wallOffset: number = 0
    ) {
        // Architectural Mapping
        let highInView = '';
        if (view === 'front') {
            if (direction === 'up') highInView = 'near';
            else if (direction === 'down') highInView = 'far';
            else if (direction === 'right') highInView = 'left';
            else if (direction === 'left') highInView = 'right';
        }
        else if (view === 'back') { // Looking from North (MinY) to South
            if (direction === 'up') highInView = 'far';
            else if (direction === 'down') highInView = 'near';
            else if (direction === 'right') highInView = 'right';
            else if (direction === 'left') highInView = 'left';
        }
        else if (view === 'left') { // Looking from West (MinX) to East
            if (direction === 'up') highInView = 'right';
            else if (direction === 'down') highInView = 'left';
            else if (direction === 'right') highInView = 'near';
            else if (direction === 'left') highInView = 'far';
        }
        else if (view === 'right') { // Looking from East (MaxX) to West
            if (direction === 'up') highInView = 'left'; // High South
            else if (direction === 'down') highInView = 'right'; // High North
            else if (direction === 'right') highInView = 'far'; // High West
            else if (direction === 'left') highInView = 'near'; // High East (Here)
        }

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;

        // --- DRAWING LOGIC ---
        // Coordinates
        const xLeftWall = wallOffset;
        const xRightWall = wallOffset + wallWidth;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        let yLeftWallTop = wallBaseH;
        let yRightWallTop = wallBaseH;
        let yLeftRoofTop = wallBaseH;
        let yRightRoofTop = wallBaseH;

        if (highInView === 'left') {
            yLeftWallTop += roofH;
            yRightWallTop += 0;
            const slope = roofH / wallWidth;
            const extraH = slope * overhang;
            yLeftRoofTop = yLeftWallTop + extraH;
            yRightRoofTop = yRightWallTop - extraH;
        } else if (highInView === 'right') {
            yLeftWallTop += 0;
            yRightWallTop += roofH;
            const slope = roofH / wallWidth;
            const extraH = slope * overhang;
            yLeftRoofTop = yLeftWallTop - extraH;
            yRightRoofTop = yRightWallTop + extraH;
        } else if (highInView === 'near') {
            yLeftWallTop += roofH;
            yRightWallTop += roofH;
            yLeftRoofTop = yLeftWallTop; // Flat
            yRightRoofTop = yRightWallTop;
        } else if (highInView === 'far') {
            yLeftWallTop += 0;
            yRightWallTop += 0;
            yLeftRoofTop = wallBaseH + roofH;
            yRightRoofTop = wallBaseH + roofH;
        }

        // Helper to add line
        const addLine = (x1: number, y1: number, x2: number, y2: number, type: 'outline' | 'detail' = 'outline') => {
            lines.push({ x1, y1, x2, y2, type });
        };

        if (highInView === 'left' || highInView === 'right') {
            // Side View (Sloped)
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop);
            const yLeftRoofBot = yLeftRoofTop - THICKNESS;
            const yRightRoofBot = yRightRoofTop - THICKNESS;
            addLine(xLeftRoof, yLeftRoofBot, xRightRoof, yRightRoofBot);
            addLine(xLeftRoof, yLeftRoofBot, xLeftRoof, yLeftRoofTop);
            addLine(xRightRoof, yRightRoofBot, xRightRoof, yRightRoofTop);

            const slopeBot = (yRightRoofBot - yLeftRoofBot) / (xRightRoof - xLeftRoof);
            const yWallLeftLimit = yLeftRoofBot + slopeBot * (xLeftWall - xLeftRoof);
            const yWallRightLimit = yLeftRoofBot + slopeBot * (xRightWall - xLeftRoof);
            addLine(xLeftWall, 0, xLeftWall, Math.min(yLeftWallTop, yWallLeftLimit));
            addLine(xRightWall, 0, xRightWall, Math.min(yRightWallTop, yWallRightLimit));
            addLine(xLeftWall, 0, xRightWall, 0); // Ground
        } else if (highInView === 'near') {
            // Front View (High Wall)
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop); // Top
            addLine(xLeftRoof, yLeftRoofTop - THICKNESS, xRightRoof, yRightRoofTop - THICKNESS); // Bottom
            addLine(xLeftRoof, yLeftRoofTop - THICKNESS, xLeftRoof, yLeftRoofTop); // Ends
            addLine(xRightRoof, yRightRoofTop - THICKNESS, xRightRoof, yRightRoofTop); // Ends
            addLine(xLeftWall, 0, xLeftWall, yLeftRoofTop - THICKNESS);
            addLine(xRightWall, 0, xRightWall, yRightRoofTop - THICKNESS);
            addLine(xLeftWall, 0, xRightWall, 0);
        } else if (highInView === 'far') {
            // Back View
            addLine(xLeftWall, 0, xLeftWall, wallBaseH);
            addLine(xRightWall, 0, xRightWall, wallBaseH);
            addLine(xLeftWall, wallBaseH, xRightWall, wallBaseH); // Wall Top (Eave)
            addLine(xLeftWall, 0, xRightWall, 0);
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop);
            addLine(xLeftRoof, wallBaseH, xLeftRoof, yLeftRoofTop);
            addLine(xRightRoof, wallBaseH, xRightRoof, yRightRoofTop);
            const hatchSpacing = 300;
            const startX = Math.ceil(xLeftRoof / hatchSpacing) * hatchSpacing;
            for (let x = startX; x <= xRightRoof; x += hatchSpacing) {
                if (x >= xLeftWall && x <= xRightWall) {
                    addLine(x, wallBaseH, x, yLeftRoofTop, 'detail');
                } else {
                    addLine(x, wallBaseH, x, yLeftRoofTop, 'detail');
                }
            }
        }
    }

    private static generateGableRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, overhang: number = 400, wallOffset: number = 0) {
        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        // Calculate roof dimensions with overhang
        const roofWidth = wallWidth + (2 * overhang);
        const mid = wallOffset + wallWidth / 2; // Peak is at center of wall
        const slope = roofH / (wallWidth / 2);
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle);

        if (view === 'left' || view === 'right') {
            // Left/Right view - show the gable end (triangular profile)
            const peakH = wallBaseH + roofH;
            const xLeftRoof = wallOffset - overhang;
            const xRightRoof = wallOffset + wallWidth + overhang;

            // Draw the triangular gable end
            // Left slope from eave to peak
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: mid, y2: peakH, type: 'outline' });
            // Right slope from peak to eave
            lines.push({ x1: mid, y1: peakH, x2: xRightRoof, y2: wallBaseH, type: 'outline' });

            // Thickness lines (offset by vOffset)
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: mid, y1: peakH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

            // End caps at overhang edges
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
        } else {
            // Front/Back view - show flat roof profile (looking along the ridge)
            const peakH = wallBaseH + roofH;
            const topH = peakH + vOffset;
            const xLeftRoof = wallOffset - overhang;
            const xRightRoof = wallOffset + wallWidth + overhang;

            // Draw rectangular profile (roof slab from the side)
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: topH, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: topH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: topH, x2: xRightRoof, y2: topH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'detail' });
        }
    }

    private static generateHipRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, buildingWidth: number, buildingDepth: number, overhang: number = 400, wallOffset: number = 0) {
        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const mid = wallOffset + wallWidth / 2; // Center of wall
        const slope = roofH / (wallWidth / 2);
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle);

        const peakH = wallBaseH + roofH;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        const ridgeRunsLeftRight = buildingWidth >= buildingDepth;
        const showRidgeLine = ridgeRunsLeftRight
            ? (view === 'front' || view === 'back')
            : (view === 'left' || view === 'right');

        if (showRidgeLine) {
            const ridgeLength = wallWidth * 0.4;
            const ridgeLeft = mid - ridgeLength / 2;
            const ridgeRight = mid + ridgeLength / 2;

            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: ridgeLeft, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: ridgeLeft, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: ridgeLeft, y1: peakH, x2: ridgeRight, y2: peakH, type: 'outline' });
            lines.push({ x1: ridgeLeft, y1: peakH + vOffset, x2: ridgeRight, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: ridgeRight, y1: peakH, x2: xRightRoof, y2: wallBaseH, type: 'outline' });
            lines.push({ x1: ridgeRight, y1: peakH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: ridgeLeft, y1: peakH, x2: ridgeLeft, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: ridgeRight, y1: peakH, x2: ridgeRight, y2: peakH + vOffset, type: 'outline' });
        } else {
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: mid, y1: peakH, x2: xRightRoof, y2: wallBaseH, type: 'outline' });
            lines.push({ x1: mid, y1: peakH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
        }
    }

    private static generateIrimoyaRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, buildingWidth: number, buildingDepth: number, overhang: number = 400, wallOffset: number = 0) {
        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const mid = wallOffset + wallWidth / 2;
        const slope = roofH / (wallWidth / 2);
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle);

        const peakH = wallBaseH + roofH;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        const skirtHRatio = 0.5;
        const skirtTopY = wallBaseH + roofH * skirtHRatio;

        const ridgeRunsLeftRight = buildingWidth >= buildingDepth;
        const showLongSide = ridgeRunsLeftRight
            ? (view === 'front' || view === 'back')
            : (view === 'left' || view === 'right');

        if (showLongSide) {
            const xRefLeft = xLeftRoof;
            const xRefRight = xRightRoof;
            const xLeftSkirtTop = xRefLeft + (mid - xRefLeft) * skirtHRatio;
            const xRightSkirtTop = xRefRight + (mid - xRefRight) * skirtHRatio;

            lines.push({ x1: xRefLeft, y1: wallBaseH, x2: xLeftSkirtTop, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xRefLeft, y1: wallBaseH + vOffset, x2: xLeftSkirtTop, y2: skirtTopY + vOffset, type: 'outline' });
            lines.push({ x1: xRefRight, y1: wallBaseH, x2: xRightSkirtTop, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xRefRight, y1: wallBaseH + vOffset, x2: xRightSkirtTop, y2: skirtTopY + vOffset, type: 'outline' });

            lines.push({ x1: xLeftSkirtTop, y1: skirtTopY, x2: xLeftSkirtTop, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftSkirtTop, y1: skirtTopY + vOffset, x2: xLeftSkirtTop, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: xRightSkirtTop, y1: skirtTopY, x2: xRightSkirtTop, y2: peakH, type: 'outline' });
            lines.push({ x1: xRightSkirtTop, y1: skirtTopY + vOffset, x2: xRightSkirtTop, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: xLeftSkirtTop, y1: peakH, x2: xRightSkirtTop, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftSkirtTop, y1: peakH + vOffset, x2: xRightSkirtTop, y2: peakH + vOffset, type: 'outline' });

            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
        } else {
            const skirtTopWidth = (wallWidth + 2 * overhang) * (1 - skirtHRatio);
            const skirtLeftX = mid - skirtTopWidth / 2;
            const skirtRightX = mid + skirtTopWidth / 2;

            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: skirtLeftX, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: skirtLeftX, y2: skirtTopY + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: skirtRightX, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH + vOffset, x2: skirtRightX, y2: skirtTopY + vOffset, type: 'outline' });
            lines.push({ x1: skirtLeftX, y1: skirtTopY, x2: skirtRightX, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: skirtLeftX, y1: skirtTopY + vOffset, x2: skirtRightX, y2: skirtTopY + vOffset, type: 'outline' });

            lines.push({ x1: skirtLeftX, y1: skirtTopY, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: skirtRightX, y1: skirtTopY, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: skirtLeftX, y1: skirtTopY + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: skirtRightX, y1: skirtTopY + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });

            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: skirtLeftX, y1: skirtTopY, x2: skirtLeftX, y2: skirtTopY + vOffset, type: 'detail' });
            lines.push({ x1: skirtRightX, y1: skirtTopY, x2: skirtRightX, y2: skirtTopY + vOffset, type: 'detail' });
        }
    }

    private static generateFlatRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, overhang: number = 400, wallOffset: number = 0) {
        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;
        const roofBottom = wallBaseH;
        const roofTop = wallBaseH + THICKNESS;

        lines.push({ x1: xLeftRoof, y1: roofTop, x2: xRightRoof, y2: roofTop, type: 'outline' });
        lines.push({ x1: xLeftRoof, y1: roofBottom, x2: xRightRoof, y2: roofBottom, type: 'outline' });
        lines.push({ x1: xLeftRoof, y1: roofBottom, x2: xLeftRoof, y2: roofTop, type: 'outline' });
        lines.push({ x1: xLeftRoof, y1: roofBottom, x2: xLeftRoof, y2: roofTop, type: 'outline' }); // duplicate
        lines.push({ x1: xRightRoof, y1: roofBottom, x2: xRightRoof, y2: roofTop, type: 'outline' });
    }

    private static generateTopView(lines: any[], width: number, depth: number, style: string, overhang: number, hasChidori?: boolean, shedDirection?: string, polygon?: Point[]) {
        lines.push({ x1: 0, y1: 0, x2: width, y2: 0, type: 'outline' });
        lines.push({ x1: width, y1: 0, x2: width, y2: depth, type: 'outline' });
        lines.push({ x1: width, y1: depth, x2: 0, y2: depth, type: 'outline' });
        lines.push({ x1: 0, y1: depth, x2: 0, y2: 0, type: 'outline' });

        if (overhang > 0) {
            const wx1 = overhang;
            const wy1 = overhang;
            const wx2 = width - overhang;
            const wy2 = depth - overhang;

            lines.push({ x1: wx1, y1: wy1, x2: wx2, y2: wy1, type: 'hidden' });
            lines.push({ x1: wx2, y1: wy1, x2: wx2, y2: wy2, type: 'hidden' });
            lines.push({ x1: wx2, y1: wy2, x2: wx1, y2: wy2, type: 'hidden' });
            lines.push({ x1: wx1, y1: wy2, x2: wx1, y2: wy1, type: 'hidden' });
        }

        if (style === 'irimoya') {
            const subWidth = width;
            const subDepth = depth;
            const cx = width / 2;
            const cy = depth / 2;
            const minDim = Math.min(width, depth);
            const inset = minDim * 0.25;
            const insetX = inset;
            const insetY = inset;
            const innerX1 = insetX;
            const innerY1 = insetY;
            const innerX2 = width - insetX;
            const innerY2 = depth - insetY;

            lines.push({ x1: 0, y1: 0, x2: innerX1, y2: innerY1, type: 'outline' });
            lines.push({ x1: width, y1: 0, x2: innerX2, y2: innerY1, type: 'outline' });
            lines.push({ x1: width, y1: depth, x2: innerX2, y2: innerY2, type: 'outline' });
            lines.push({ x1: 0, y1: depth, x2: innerX1, y2: innerY2, type: 'outline' });

            lines.push({ x1: innerX1, y1: innerY1, x2: innerX2, y2: innerY1, type: 'outline' });
            lines.push({ x1: innerX2, y1: innerY1, x2: innerX2, y2: innerY2, type: 'outline' });
            lines.push({ x1: innerX2, y1: innerY2, x2: innerX1, y2: innerY2, type: 'outline' });
            lines.push({ x1: innerX1, y1: innerY2, x2: innerX1, y2: innerY1, type: 'outline' });

            const ridgeRunsLeftRight = width >= depth;
            if (ridgeRunsLeftRight) {
                lines.push({ x1: innerX1, y1: cy, x2: innerX2, y2: cy, type: 'outline' });
            } else {
                lines.push({ x1: cx, y1: innerY1, x2: cx, y2: innerY2, type: 'outline' });
            }

        } else if (style === 'hip') {
            const cx = width / 2;
            const cy = depth / 2;
            const ridgeRunsLeftRight = width >= depth;
            if (ridgeRunsLeftRight) {
                const rl = Math.max(0, width - depth);
                const rx1 = (width - rl) / 2;
                const rx2 = (width + rl) / 2;
                lines.push({ x1: rx1, y1: cy, x2: rx2, y2: cy, type: 'outline' });
                lines.push({ x1: 0, y1: 0, x2: rx1, y2: cy, type: 'outline' });
                lines.push({ x1: width, y1: 0, x2: rx2, y2: cy, type: 'outline' });
                lines.push({ x1: width, y1: depth, x2: rx2, y2: cy, type: 'outline' });
                lines.push({ x1: 0, y1: depth, x2: rx1, y2: cy, type: 'outline' });
            } else {
                const rl = Math.max(0, depth - width);
                const ry1 = (depth - rl) / 2;
                const ry2 = (depth + rl) / 2;
                lines.push({ x1: cx, y1: ry1, x2: cx, y2: ry2, type: 'outline' });
                lines.push({ x1: 0, y1: 0, x2: cx, y2: ry1, type: 'outline' });
                lines.push({ x1: width, y1: 0, x2: width, y2: ry1, type: 'outline' });
                lines.push({ x1: width, y1: depth, x2: cx, y2: ry2, type: 'outline' });
                lines.push({ x1: 0, y1: depth, x2: 0, y2: ry2, type: 'outline' });
            }
        } else if (style === 'gable') {
            const cx = width / 2;
            const cy = depth / 2;
            const ridgeRunsLeftRight = width >= depth;
            if (ridgeRunsLeftRight) {
                lines.push({ x1: 0, y1: cy, x2: width, y2: cy, type: 'outline' });
            } else {
                lines.push({ x1: cx, y1: 0, x2: cx, y2: depth, type: 'outline' });
            }
        } else if (style === 'shed') {
            // The input 'polygon' is the INNER Wall Polygon.
            // We need to OFFSET it by 'overhang' to get the outer roof line.

            // Note: RoofGeometryBuilder.getOffsetPolygon expects meters, but our polygon is in mm.
            // However, the math is unit-agnostic 't'. overhang is in mm.
            // We need to convert polygon to {x,y} array for helper.
            // But wait, ElevationGenerator is in a separate file. Passing RoofGeometryBuilder might be tricky due to imports/deps.
            // Let's rely on simple drawing if import is hard, BUT we made RoofGeometryBuilder helpers public static.

            // Assuming polygon is [{x,y}, ...] in mm.

            // Draw Inner Walls (Hidden/Dashed)
            // for (let i = 0; i < polygon.length; i++) {
            //     const p1 = polygon[i];
            //     const p2 = polygon[(i + 1) % polygon.length];
            //     lines.push({ x1: p1.x - bounds.minX, y1: p1.y - bounds.minY, x2: p2.x - bounds.minX, y2: p2.y - bounds.minY, type: 'hidden' });
            // }

            // Draw Outer Roof (Solid)
            // Since we don't have the offset polygon calculation here easily without importing heavy 3D logic (which depends on THREE),
            // and the user provided an image showing a RECTANGLE currently, but expects the SHAPE.
            // If the shape is L-shaped, the Inner Walls are L-shaped.
            // The Outer Roof is also L-shaped (Inner + Overhang).
            // IF we can't compute offset, we at least draw the Inner Walls as Solid (better than Rect) and maybe skip Overhang or approximate?
            // BETTER: Use a simple offset loop here if possible?
            // Actually, for 2D view, just drawing the Polygon (which is Walls) as "Outline" is already a huge improvement over a Bounding Box.
            // But technically, Top View should show Roof Edge.
            // Let's draw the Wall Polygon as "Outline" for now (or dashed if we want to be strict).
            // But if we only draw dashed, and no solid, it looks weird.
            // Let's draw Wall Polygon as Solid for now to match the shape.
            // REVISION: Draw Polygon (Walls) as Solid. (Ignoring overhang visualization for complex poly to avoid artifacts without robust clipper).

            // DRAW POLYGON SHAPE
            // Fallback to simple rectangle if polygon is not provided
            if (!polygon || polygon.length < 2) {
                lines.push({ x1: 0, y1: 0, x2: width, y2: 0, type: 'outline' });
                lines.push({ x1: width, y1: 0, x2: width, y2: depth, type: 'outline' });
                lines.push({ x1: width, y1: depth, x2: 0, y2: depth, type: 'outline' });
                lines.push({ x1: 0, y1: depth, x2: 0, y2: 0, type: 'outline' });
            } else {
                const bounds = ElevationGenerator.getBounds(polygon);
                for (let i = 0; i < polygon.length; i++) {
                    const p1 = polygon[i];
                    const p2 = polygon[(i + 1) % polygon.length];
                    // Offset to local coords (0,0 at min)
                    lines.push({ x1: p1.x - bounds.minX, y1: p1.y - bounds.minY, x2: p2.x - bounds.minX, y2: p2.y - bounds.minY, type: 'outline' });
                }
            }

            // Draw arrow in center (same as before)
            const arrowLen = Math.min(width, depth) * 0.3;
            const headSize = arrowLen * 0.3;

            // Calculate center based on polygon bounds if available, otherwise use width/depth
            let cx, cy;
            let lcx, lcy; // Local center X, Y relative to (0,0) of the drawing area
            if (polygon && polygon.length >= 2) {
                const bounds = ElevationGenerator.getBounds(polygon);
                cx = (bounds.minX + bounds.maxX) / 2;
                cy = (bounds.minY + bounds.maxY) / 2;
                lcx = cx - bounds.minX;
                lcy = cy - bounds.minY;
            } else {
                cx = width / 2;
                cy = depth / 2;
                lcx = cx;
                lcy = cy;
            }

            let x1 = lcx, y1 = lcy, x2 = lcx, y2 = lcy;

            // shedDirection: Arrow points in Flow Direction (Descending)
            // up: Flow North. Arrow Up.
            // down: Flow South. Arrow Down.
            if (shedDirection === 'up') {
                x1 = lcx; y1 = lcy + arrowLen / 2;
                x2 = lcx; y2 = lcy - arrowLen / 2;
                // Text label 'Low' at top? 'High' at bottom?
            } else if (shedDirection === 'down') {
                x1 = lcx; y1 = lcy - arrowLen / 2;
                x2 = lcx; y2 = lcy + arrowLen / 2;
            } else if (shedDirection === 'left') {
                x1 = lcx + arrowLen / 2; y1 = lcy;
                x2 = lcx - arrowLen / 2; y2 = lcy;
            } else if (shedDirection === 'right') {
                x1 = lcx - arrowLen / 2; y1 = lcy;
                x2 = lcx + arrowLen / 2; y2 = lcy;
            }

            lines.push({ x1, y1, x2, y2, type: 'outline' });
            // Arrow Head at (x2, y2)
            if (shedDirection === 'up') {
                lines.push({ x1: x2 - headSize / 2, y1: y2 + headSize, x2: x2, y2: y2, type: 'outline' });
                lines.push({ x1: x2 + headSize / 2, y1: y2 + headSize, x2: x2, y2: y2, type: 'outline' });
            } else if (shedDirection === 'down') {
                lines.push({ x1: x2 - headSize / 2, y1: y2 - headSize, x2: x2, y2: y2, type: 'outline' });
                lines.push({ x1: x2 + headSize / 2, y1: y2 - headSize, x2: x2, y2: y2, type: 'outline' });
            } else if (shedDirection === 'left') {
                lines.push({ x1: x2 + headSize, y1: y2 - headSize / 2, x2: x2, y2: y2, type: 'outline' });
                lines.push({ x1: x2 + headSize, y1: y2 + headSize / 2, x2: x2, y2: y2, type: 'outline' });
            } else if (shedDirection === 'right') {
                lines.push({ x1: x2 - headSize, y1: y2 - headSize / 2, x2: x2, y2: y2, type: 'outline' });
                lines.push({ x1: x2 - headSize, y1: y2 + headSize / 2, x2: x2, y2: y2, type: 'outline' });
            }
        }

        // --- Draw Chidori (Top View) ---
        if (hasChidori && (style === 'hip' || style === 'gable' || style === 'irimoya')) {
            // Chidori Position (on MinY side / Back)
            // Width: 30% of Total Width
            // Position: Centered X
            // Depth/ Y pos:
            // Starts at Eave (MinY = 0) ? No, 3D logic says distFromEaves = Length * 0.2.
            // So Chidori 'Front' (Tip projection) starts at Y = Depth * 0.2 ?
            // Wait, Tip is the PEAK. Left/Right corners are at Base Z.
            // In Top View:
            // Chidori Ridge runs from TargetY (Front) to Inward (Back).
            // TargetY location on map:
            // "Front" of Chidori is facing OUT.
            // If placed on MinY slope: MinY is the Eave. Center is Ridge.
            // Chidori Front is closer to MinY.

            // NOTE: In 3D builder: const latDir = new THREE.Vector3(0, 0, -1); // MinY direction
            // targetY is 20% in from MinY.

            // Assuming 0,0 is top-left, and Y increases downwards.
            // MinY side is the top edge (y=0).
            // Chidori is placed on the 'back' side, which is the MinY side.
            // So the front of the Chidori (the part closest to the edge of the main roof)
            // will be at Y = overhang.
            // The 3D builder uses `distFromEaves = Length * 0.2` for the tip.
            // Let's assume the Chidori's 'front' edge in top view aligns with the main roof's eave.
            // So, the Chidori's base (front edge) is at Y = overhang.

            const wallWidth = width - 2 * overhang; // Approx logic
            const chidoriWidth = wallWidth * 0.3;
            const halfW = chidoriWidth / 2;

            const cx = width / 2;

            // The 'front' of the chidori in top view, which is its widest part.
            // This aligns with the main roof's eave.
            const chidoriFrontY = overhang;

            // Length of Chidori Ridge in Top View.
            // If slopes are equal (45 deg typically in plan for hip intersections), then Length = HalfWidth.
            // So Ridge Length = ChidoriWidth / 2.
            const ridgeLen = halfW;

            // The 'back' of the chidori ridge, going inward from the eave.
            const chidoriBackY = chidoriFrontY + ridgeLen;

            // Draw Chidori Ridge
            lines.push({ x1: cx, y1: chidoriFrontY, x2: cx, y2: chidoriBackY, type: 'outline' });

            // Draw Valleys / Intersection Lines
            // Left Corner of Chidori's front edge: (cx - halfW, chidoriFrontY)
            // Right Corner of Chidori's front edge: (cx + halfW, chidoriFrontY)
            // Intersection Point (TipIn): (cx, chidoriBackY)

            const leftX = cx - halfW;
            const rightX = cx + halfW;

            lines.push({ x1: leftX, y1: chidoriFrontY, x2: cx, y2: chidoriBackY, type: 'outline' }); // Left Valley
            lines.push({ x1: rightX, y1: chidoriFrontY, x2: cx, y2: chidoriBackY, type: 'outline' }); // Right Valley

            // Front Edge connecting corners
            lines.push({ x1: leftX, y1: chidoriFrontY, x2: rightX, y2: chidoriFrontY, type: 'outline' });
        }
    }
}
