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
    };
    polygon: Point[];
}

export class ElevationGenerator {
    public static readonly ROOF_THICKNESS = 150; // Visual thickness of roof slab

    /**
     * Generates line drawing paths for different elevations
     */
    static generateElevationPaths(data: ElevationData, view: 'front' | 'back' | 'left' | 'right' | 'top') {
        const { style, rise, run, shedDirection, overhang = 400 } = data.settings;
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
                break;
            case 'top':
                viewWidth = width;
                break;
        }

        if (view === 'top') {
            // Top View - Plan View
            this.generateTopView(lines, width, depth, style, overhang);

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
        } else if (style === 'hip') {
            // Hip roof has sloped surfaces on ALL sides (not just front/back like Gable)
            // Ridge direction depends on building shape
            this.generateHipRoof(lines, wallWidth, wallHeight, roofHeight, view, width, depth, overhang, wallOffset);
        } else if (style === 'irimoya') {
            // Irimoya (Hip-and-Gable)
            this.generateIrimoyaRoof(lines, wallWidth, wallHeight, roofHeight, view, width, depth, overhang, wallOffset);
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
        // View: 'front' (South), 'back' (North), 'left' (West), 'right' (East)
        // High Side Logic based on Direction:
        // 'down' -> High at Top (North/MinY)
        // 'up' -> High at Bottom (South/MaxY)
        // 'left' -> High at Right (East/MaxX) (Flows Left/West)
        // 'right' -> High at Left (West/MinX) (Flows Right/East)

        let highInView = ''; // 'left', 'right', 'near', 'far' (relative to view)

        // Determine where the High Side is relative to the View
        if (view === 'front') { // Looking from South (MaxY) to North
            // Left is West, Right is East
            if (direction === 'up') highInView = 'near'; // High South (Here)
            else if (direction === 'down') highInView = 'far'; // High North (Back)
            else if (direction === 'right') highInView = 'left'; // High Left (West) - wait, right button flows right, high is left/West.
            else if (direction === 'left') highInView = 'right'; // High Right (East)
        }
        else if (view === 'back') { // Looking from North (MinY) to South
            // Left is East (MaxX) for standard projection?
            // "North Elevation" looks AT the North face. 
            // So we face South. Left is East. Right is West.
            if (direction === 'up') highInView = 'far'; // High South (Back)
            else if (direction === 'down') highInView = 'near'; // High North (Here)
            else if (direction === 'right') highInView = 'right'; // High Left/West (which is Right of view)
            else if (direction === 'left') highInView = 'left'; // High Right/East (which is Left of view)
        }
        else if (view === 'left') { // Looking from West (MinX) to East
            // Left is North (MinY). Right is South (MaxY).
            if (direction === 'up') highInView = 'right'; // High South
            else if (direction === 'down') highInView = 'left'; // High North
            else if (direction === 'right') highInView = 'near'; // High West (Here) - flows right/East?
            // Wait. 'right' button -> High Left/West. Left/West is Here. So High Here. OK.
            else if (direction === 'left') highInView = 'far'; // High East
        }
        else if (view === 'right') { // Looking from East (MaxX) to West
            // Left is South (MaxY). Right is North (MinY).
            if (direction === 'up') highInView = 'left'; // High South
            else if (direction === 'down') highInView = 'right'; // High North
            else if (direction === 'right') highInView = 'far'; // High West
            else if (direction === 'left') highInView = 'near'; // High East (Here)
        }

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;

        // --- DRAWING LOGIC ---
        // 1. Calculate Roof Line Endpoints
        // We have overhang. Scaling ratio for roof slope.
        // If sloping Left-Right (in view):
        // Wall spans 0 to width.
        // Roof spans -overhang to width+overhang.
        // Height diff over WallWidth = roofH.
        // Slope = roofH / width.
        // Extra Height at overhang = Slope * overhang.

        // Coordinates
        // Walls are inset by overhang
        const xLeftWall = wallOffset;
        const xRightWall = wallOffset + wallWidth;
        // Roof extends with overhang from wall edges
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        let yLeftWallTop = wallBaseH;
        let yRightWallTop = wallBaseH;
        let yLeftRoofTop = wallBaseH;
        let yRightRoofTop = wallBaseH;

        if (highInView === 'left') {
            // High Left, Low Right
            yLeftWallTop += roofH;
            yRightWallTop += 0;

            const slope = roofH / wallWidth; // vertical / horizontal
            const extraH = slope * overhang;

            yLeftRoofTop = yLeftWallTop + extraH;
            yRightRoofTop = yRightWallTop - extraH;

        } else if (highInView === 'right') {
            // Low Left, High Right
            yLeftWallTop += 0;
            yRightWallTop += roofH;

            const slope = roofH / wallWidth;
            const extraH = slope * overhang;

            yLeftRoofTop = yLeftWallTop - extraH;
            yRightRoofTop = yRightWallTop + extraH;

        } else if (highInView === 'near') {
            // High Near (Flat horizontal in 2D, high)
            yLeftWallTop += roofH;
            yRightWallTop += roofH;
            yLeftRoofTop = yLeftWallTop; // Flat
            yRightRoofTop = yRightWallTop;
        } else if (highInView === 'far') {
            // High Far (Flat horizontal in 2D, low wall visible, high roof visible above)
            yLeftWallTop += 0; // Wall is low
            yRightWallTop += 0;
            yLeftRoofTop = wallBaseH + roofH; // Roof sits high
            yRightRoofTop = wallBaseH + roofH;
        }

        // 2. Draw Roof Slab
        // We need 4 points for the slab quad (Section view) OR just lines (Front view)

        // Helper to add line
        const addLine = (x1: number, y1: number, x2: number, y2: number, type: 'outline' | 'detail' = 'outline') => {
            lines.push({ x1, y1, x2, y2, type });
        };

        if (highInView === 'left' || highInView === 'right') {
            // Side View (Sloped)

            // Top Edge
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop);

            // Bottom Edge (Fascia)
            // Perpendicular thickness? Or Vertical? Simple vertical offset for sketch is okay, 
            // but perpendicular is better. Let's do simple Vertical for now or slightly better.
            // Let's do Vertical offset for simplicity of "Elevation" often used.
            // Or better: x offsets slightly to keep thickness uniform? 
            // Let's just drop Y by THICKNESS for the bottom line.

            const yLeftRoofBot = yLeftRoofTop - THICKNESS;
            const yRightRoofBot = yRightRoofTop - THICKNESS;

            addLine(xLeftRoof, yLeftRoofBot, xRightRoof, yRightRoofBot);
            addLine(xLeftRoof, yLeftRoofBot, xLeftRoof, yLeftRoofTop);
            addLine(xRightRoof, yRightRoofBot, xRightRoof, yRightRoofTop);

            // Wall Lines (Vertical)
            // Clip wall to roof bottom?
            // Determine intersection y at x=0 and x=width
            // Map x to y on the Bottom Roof Line:
            // y = m*x + c
            // slopeBot = (yRightRoofBot - yLeftRoofBot) / (xRightRoof - xLeftRoof)
            // yAt0 = yLeftRoofBot + slopeBot * (0 - xLeftRoof)
            const slopeBot = (yRightRoofBot - yLeftRoofBot) / (xRightRoof - xLeftRoof);
            const yWallLeftLimit = yLeftRoofBot + slopeBot * (xLeftWall - xLeftRoof);
            const yWallRightLimit = yLeftRoofBot + slopeBot * (xRightWall - xLeftRoof);

            addLine(xLeftWall, 0, xLeftWall, Math.min(yLeftWallTop, yWallLeftLimit));
            addLine(xRightWall, 0, xRightWall, Math.min(yRightWallTop, yWallRightLimit));
            addLine(xLeftWall, 0, xRightWall, 0); // Ground

        } else if (highInView === 'near') {
            // Front View (High Wall)
            // Wall blocks everything behind?
            // Roof is just a rectangle on top?
            // Overhang extends L/R.

            // Roof Rect
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop); // Top
            addLine(xLeftRoof, yLeftRoofTop - THICKNESS, xRightRoof, yRightRoofTop - THICKNESS); // Bottom
            addLine(xLeftRoof, yLeftRoofTop - THICKNESS, xLeftRoof, yLeftRoofTop); // Ends
            addLine(xRightRoof, yRightRoofTop - THICKNESS, xRightRoof, yRightRoofTop); // Ends

            // Wall
            // Wall goes up to Roof Bottom
            addLine(xLeftWall, 0, xLeftWall, yLeftRoofTop - THICKNESS);
            addLine(xRightWall, 0, xRightWall, yRightRoofTop - THICKNESS);
            addLine(xLeftWall, 0, xRightWall, 0);

        } else if (highInView === 'far') {
            // Back View (Low Wall visible, High Roof background)
            // We see the roof surface sloping up away from us.

            // Wall Rect (Foreground)
            addLine(xLeftWall, 0, xLeftWall, wallBaseH);
            addLine(xRightWall, 0, xRightWall, wallBaseH);
            addLine(xLeftWall, wallBaseH, xRightWall, wallBaseH); // Wall Top (Eave)
            addLine(xLeftWall, 0, xRightWall, 0);

            // Roof (Background)
            // Roof Top Edge (Ridge)
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop);

            // Side Rakes (Connecting wall top to ridge outer edge)
            addLine(xLeftRoof, wallBaseH, xLeftRoof, yLeftRoofTop);
            addLine(xRightRoof, wallBaseH, xRightRoof, yRightRoofTop);

            // Roof Surface Hatching (Vertical Lines)
            const hatchSpacing = 300; // mm
            const startX = Math.ceil(xLeftRoof / hatchSpacing) * hatchSpacing;
            for (let x = startX; x <= xRightRoof; x += hatchSpacing) {
                // Calculate y top (on ridge)
                // y is linear from wallBaseH to yLeftRoofTop? No.
                // It's a plane. But in this view (Front/Back), the Ridge is horizontal (yLeftRoofTop == yRightRoofTop theoretically if slope is pure up/down).
                // If direction is up/down, yLeftRoofTop and yRightRoofTop are same.
                // If direction includes some twist? No, simpler.

                // Clip hatch to roof surface
                // Bottom is wallBaseH (or eave line). Top is Ridge.
                if (x >= xLeftWall && x <= xRightWall) {
                    addLine(x, wallBaseH, x, yLeftRoofTop, 'detail');
                } else {
                    // Overhang area
                    addLine(x, wallBaseH, x, yLeftRoofTop, 'detail');
                }
            }
        }
    }

    private static generateGableRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, overhang: number = 400, wallOffset: number = 0) {
        // Simple Gable assumption: Peak runs Left-Right or Front-Back?
        // Usually long-axis. Let's assume Ridge is horizontal (Left-Right) for Front View.

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        // Calculate roof dimensions with overhang
        const roofWidth = wallWidth + (2 * overhang);
        const mid = wallOffset + wallWidth / 2; // Peak is at center of wall
        const slope = roofH / (wallWidth / 2);
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle); // Vertical offset for perpendicular thickness

        if (view === 'front' || view === 'back') {
            const peakH = wallBaseH + roofH;
            const xLeftRoof = wallOffset - overhang;
            const xRightRoof = wallOffset + wallWidth + overhang;

            // Bottom Surface (Structure) - extends with overhang
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: mid, y1: peakH, x2: xRightRoof, y2: wallBaseH, type: 'outline' });

            // Top Surface (Finish)
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: mid, y1: peakH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

            // Fascia Ends
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

        } else {
            // Rectangular Side - roof extends with overhang
            const peakH = wallBaseH + roofH;
            const topH = peakH + vOffset;
            const xLeftRoof = wallOffset - overhang;
            const xRightRoof = wallOffset + wallWidth + overhang;

            // Outline Box
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: topH, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: topH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: topH, x2: xRightRoof, y2: topH, type: 'outline' });

            // Fascia Line Detail (Eave thickness visible on side)
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'detail' });
        }
    }

    private static generateHipRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, buildingWidth: number, buildingDepth: number, overhang: number = 400, wallOffset: number = 0) {
        // Hip roof has sloped surfaces on ALL four sides
        // Ridge line runs along the LONGER axis of the building:
        // - If width > depth: Ridge runs left-right → front/back views show ridge line
        // - If depth > width: Ridge runs front-back → left/right views show ridge line

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const mid = wallOffset + wallWidth / 2; // Center of wall
        const slope = roofH / (wallWidth / 2);
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle); // Vertical offset for perpendicular thickness

        const peakH = wallBaseH + roofH;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        // Determine if this view shows ridge line or single peak
        // Ridge runs along longer axis
        const ridgeRunsLeftRight = buildingWidth >= buildingDepth;
        const showRidgeLine = ridgeRunsLeftRight
            ? (view === 'front' || view === 'back')  // Looking perpendicular to ridge
            : (view === 'left' || view === 'right');  // Looking perpendicular to ridge

        if (showRidgeLine) {
            // Views perpendicular to ridge: Show ridge line (trapezoidal shape)

            // Hip roof has a horizontal ridge line at the top
            // Ridge line length is approximately 40% of wall width
            const ridgeLength = wallWidth * 0.4;
            const ridgeLeft = mid - ridgeLength / 2;
            const ridgeRight = mid + ridgeLength / 2;

            // Left slope - from left edge to ridge start
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: ridgeLeft, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: ridgeLeft, y2: peakH + vOffset, type: 'outline' });

            // Ridge line (horizontal line at peak)
            lines.push({ x1: ridgeLeft, y1: peakH, x2: ridgeRight, y2: peakH, type: 'outline' });
            lines.push({ x1: ridgeLeft, y1: peakH + vOffset, x2: ridgeRight, y2: peakH + vOffset, type: 'outline' });

            // Right slope - from ridge end to right edge
            lines.push({ x1: ridgeRight, y1: peakH, x2: xRightRoof, y2: wallBaseH, type: 'outline' });
            lines.push({ x1: ridgeRight, y1: peakH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });


            // Fascia Ends
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

            // Ridge line ends (vertical connections)
            lines.push({ x1: ridgeLeft, y1: peakH, x2: ridgeLeft, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: ridgeRight, y1: peakH, x2: ridgeRight, y2: peakH + vOffset, type: 'outline' });

        } else {
            // Views parallel to ridge: Show single peak (triangular shape)
            // No ridge line visible from this angle

            // Left slope
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });

            // Right slope
            lines.push({ x1: mid, y1: peakH, x2: xRightRoof, y2: wallBaseH, type: 'outline' });
            lines.push({ x1: mid, y1: peakH + vOffset, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

            // Fascia Ends
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });
        }
    }

    private static generateIrimoyaRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, view: string, buildingWidth: number, buildingDepth: number, overhang: number = 400, wallOffset: number = 0) {
        // Irimoya is Hip base (skirt) + Gable top.
        // Profile depends on orientation.

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const mid = wallOffset + wallWidth / 2;
        const slope = roofH / (wallWidth / 2); // Average slope
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle);

        const peakH = wallBaseH + roofH;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        // Skirt Height = 50% of total Roof Height (consistent with Side view)
        const skirtHRatio = 0.5;
        const skirtTopY = wallBaseH + roofH * skirtHRatio;

        const ridgeRunsLeftRight = buildingWidth >= buildingDepth;
        const showLongSide = ridgeRunsLeftRight
            ? (view === 'front' || view === 'back')
            : (view === 'left' || view === 'right');

        if (showLongSide) {
            // Long Side View (Front/Back)
            // It should show the Hip Skirt (sloped) at the bottom, and the Gable End (Vertical profile) at the top.

            // Calculate X at Skirt Top Level based on linear slope to center
            // (Assuming the Hip lines converge towards the center peak)
            const xRefLeft = xLeftRoof;
            const xRefRight = xRightRoof;

            // Interpolate x at skirt height
            const xLeftSkirtTop = xRefLeft + (mid - xRefLeft) * skirtHRatio;
            const xRightSkirtTop = xRefRight + (mid - xRefRight) * skirtHRatio;

            // DRAW SKIRT (Bottom Sloped Part)
            // Left Slope
            lines.push({ x1: xRefLeft, y1: wallBaseH, x2: xLeftSkirtTop, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xRefLeft, y1: wallBaseH + vOffset, x2: xLeftSkirtTop, y2: skirtTopY + vOffset, type: 'outline' });

            // Right Slope
            lines.push({ x1: xRefRight, y1: wallBaseH, x2: xRightSkirtTop, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xRefRight, y1: wallBaseH + vOffset, x2: xRightSkirtTop, y2: skirtTopY + vOffset, type: 'outline' });

            // DRAW GABLE TOP (Vertical Ends + Ridge)
            // From Skirt Top, the profile goes Vertically up to the Ridge level (representing the Gable End wall/overhang edge)

            // Left Vertical Side
            lines.push({ x1: xLeftSkirtTop, y1: skirtTopY, x2: xLeftSkirtTop, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftSkirtTop, y1: skirtTopY + vOffset, x2: xLeftSkirtTop, y2: peakH + vOffset, type: 'outline' });

            // Right Vertical Side
            lines.push({ x1: xRightSkirtTop, y1: skirtTopY, x2: xRightSkirtTop, y2: peakH, type: 'outline' });
            lines.push({ x1: xRightSkirtTop, y1: skirtTopY + vOffset, x2: xRightSkirtTop, y2: peakH + vOffset, type: 'outline' });

            // Ridge (Top Horizontal)
            lines.push({ x1: xLeftSkirtTop, y1: peakH, x2: xRightSkirtTop, y2: peakH, type: 'outline' });
            lines.push({ x1: xLeftSkirtTop, y1: peakH + vOffset, x2: xRightSkirtTop, y2: peakH + vOffset, type: 'outline' });

            // Fascia Ends (Bottom)
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

            // Visual break line at skirt top (optional, but good for clarity)
            // lines.push({ x1: xLeftSkirtTop, y1: skirtTopY, x2: xRightSkirtTop, y2: skirtTopY, type: 'detail' });

        } else {
            // Short Side / Gable End View
            // Existing logic for Triangle on top of Trapezoid

            // Skirt Width at Top
            // Note: calculating this consistently with the front view logic
            const skirtTopWidth = (wallWidth + 2 * overhang) * (1 - skirtHRatio);
            const skirtLeftX = mid - skirtTopWidth / 2;
            const skirtRightX = mid + skirtTopWidth / 2;

            // DRAW SKIRT (Trapezoid Base)
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: skirtLeftX, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xLeftRoof, y1: wallBaseH + vOffset, x2: skirtLeftX, y2: skirtTopY + vOffset, type: 'outline' });

            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: skirtRightX, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH + vOffset, x2: skirtRightX, y2: skirtTopY + vOffset, type: 'outline' });

            // Horizontal Line at Skirt Top
            lines.push({ x1: skirtLeftX, y1: skirtTopY, x2: skirtRightX, y2: skirtTopY, type: 'outline' });
            lines.push({ x1: skirtLeftX, y1: skirtTopY + vOffset, x2: skirtRightX, y2: skirtTopY + vOffset, type: 'outline' });

            // DRAW GABLE TRIANGLE (Top)
            lines.push({ x1: skirtLeftX, y1: skirtTopY, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: skirtRightX, y1: skirtTopY, x2: mid, y2: peakH, type: 'outline' });

            lines.push({ x1: skirtLeftX, y1: skirtTopY + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: skirtRightX, y1: skirtTopY + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });

            // Fascia Ends
            lines.push({ x1: xLeftRoof, y1: wallBaseH, x2: xLeftRoof, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: xRightRoof, y1: wallBaseH, x2: xRightRoof, y2: wallBaseH + vOffset, type: 'outline' });

            // Vertical connection detail
            lines.push({ x1: skirtLeftX, y1: skirtTopY, x2: skirtLeftX, y2: skirtTopY + vOffset, type: 'detail' });
            lines.push({ x1: skirtRightX, y1: skirtTopY, x2: skirtRightX, y2: skirtTopY + vOffset, type: 'detail' });
        }
    }

    private static generateFlatRoof(lines: any[], wallWidth: number, wallBaseH: number, roofH: number, overhang: number = 400, wallOffset: number = 0) {
        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const xLeftRoof = wallOffset - overhang;
        const xRightRoof = wallOffset + wallWidth + overhang;

        // Flat roof sits at the eave height (wallBaseH)
        // It's just a horizontal box with thickness
        const roofBottom = wallBaseH;
        const roofTop = wallBaseH + THICKNESS;

        // Top line (roof surface)
        lines.push({ x1: xLeftRoof, y1: roofTop, x2: xRightRoof, y2: roofTop, type: 'outline' });

        // Bottom line (underside)
        lines.push({ x1: xLeftRoof, y1: roofBottom, x2: xRightRoof, y2: roofBottom, type: 'outline' });

        // Left edge
        lines.push({ x1: xLeftRoof, y1: roofBottom, x2: xLeftRoof, y2: roofTop, type: 'outline' });

        // Left edge
        lines.push({ x1: xLeftRoof, y1: roofBottom, x2: xLeftRoof, y2: roofTop, type: 'outline' });

        // Right edge
        lines.push({ x1: xRightRoof, y1: roofBottom, x2: xRightRoof, y2: roofTop, type: 'outline' });
    }

    private static generateTopView(lines: any[], width: number, depth: number, style: string, overhang: number) {
        // Plan view.
        // Coordinates: 0,0 top-left (or minX, minY).
        // 0 to Width, 0 to Depth (Roof Dimensions including overhang matches width/depth passed in).
        // BUT wait: 'width' and 'depth' passed here are calculated from polygon.
        // As established, Polygon is Roof Boundary (includes overhang).
        // So 0,0 to Width,Depth IS the Roof footprint.

        // Draw Outer Boundary
        lines.push({ x1: 0, y1: 0, x2: width, y2: 0, type: 'outline' });
        lines.push({ x1: width, y1: 0, x2: width, y2: depth, type: 'outline' });
        lines.push({ x1: width, y1: depth, x2: 0, y2: depth, type: 'outline' });
        lines.push({ x1: 0, y1: depth, x2: 0, y2: 0, type: 'outline' });

        // Dashed Wall Line (Inset by overhang)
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
            // Hip Skirt (Bottom 50%) + Gable Top (Top 50%)
            // The logic: Inner Box is 50% inset from Eaves to Center.
            // Center
            const cx = width / 2;
            const cy = depth / 2;

            // Inset ratio 0.5 based on MINIMUM dimension to ensure uniform inset (like offset polygon)
            // Edge is 0. Center is width/2. Distance = width/2. 50% is width/4.
            const minDim = Math.min(width, depth);
            const inset = minDim * 0.25;

            const insetX = inset;
            const insetY = inset;

            const innerX1 = insetX;
            const innerY1 = insetY;
            const innerX2 = width - insetX;
            const innerY2 = depth - insetY;

            // Hip Lines (Corners to Inner Box)
            lines.push({ x1: 0, y1: 0, x2: innerX1, y2: innerY1, type: 'outline' }); // TL
            lines.push({ x1: width, y1: 0, x2: innerX2, y2: innerY1, type: 'outline' }); // TR
            lines.push({ x1: width, y1: depth, x2: innerX2, y2: innerY2, type: 'outline' }); // BR
            lines.push({ x1: 0, y1: depth, x2: innerX1, y2: innerY2, type: 'outline' }); // BL

            // Inner Box (Base of Gable)
            lines.push({ x1: innerX1, y1: innerY1, x2: innerX2, y2: innerY1, type: 'outline' });
            lines.push({ x1: innerX2, y1: innerY1, x2: innerX2, y2: innerY2, type: 'outline' });
            lines.push({ x1: innerX2, y1: innerY2, x2: innerX1, y2: innerY2, type: 'outline' });
            lines.push({ x1: innerX1, y1: innerY2, x2: innerX1, y2: innerY1, type: 'outline' });

            // Ridge
            // Determine orientation based on Width vs Depth
            const ridgeRunsLeftRight = width >= depth;

            if (ridgeRunsLeftRight) {
                // Ridge runs L-R in center of Inner Box
                // Ridge Endpoints
                // For typical Irimoya/Gable, ridge goes full length of Inner Box (Gable Walls are at ends)
                lines.push({ x1: innerX1, y1: cy, x2: innerX2, y2: cy, type: 'outline' });

                // Valleys (Gable Ends have no valleys if vertical walls... wait)
                // If the ends are vertical walls, there are no slopes at the ends of the ridge inside the inner box.
                // It is just 2 slopes (Front/Back) meeting at Ridge.
                // So Inner Box Top Edge -> Ridge. Inner Box Bottom Edge -> Ridge.
                // These are planes.
                // Do we draw lines? Just the Ridge line and Inner Box Rect describes it fully.
                // (Plane 1: innerX1,innerY1 - innerX2,innerY1 - innerX2, cy - innerX1, cy)
            } else {
                // Ridge runs F-B
                lines.push({ x1: cx, y1: innerY1, x2: cx, y2: innerY2, type: 'outline' });
            }

        } else if (style === 'hip') {
            // Standard Hip
            const cx = width / 2;
            const cy = depth / 2;
            // Ridge length
            const ridgeRunsLeftRight = width >= depth;
            // Hip: Ridge Length = Width - Depth (if 45deg/uniform slope).
            // Let's assume uniform slope.
            // But we have independent run/rise...
            // Visual approximation: Ridge is center segment.

            if (ridgeRunsLeftRight) {
                const diff = width - depth; // Approx
                const rLeft = (width - diff) / 2; // No. (width - (w-d))/2 = d/2.
                // Center is w/2. rLeft = w/2 - diff/2. rRight = w/2 + diff/2.
                // Length = diff.
                // If diff < 0 (w < d), handled by else.
                // If diff approx 0 (square), ridge is a point.
                const rl = Math.max(0, width - depth);
                const rx1 = (width - rl) / 2;
                const rx2 = (width + rl) / 2;

                lines.push({ x1: rx1, y1: cy, x2: rx2, y2: cy, type: 'outline' }); // Ridge
                lines.push({ x1: 0, y1: 0, x2: rx1, y2: cy, type: 'outline' });
                lines.push({ x1: width, y1: 0, x2: rx2, y2: cy, type: 'outline' });
                lines.push({ x1: width, y1: depth, x2: rx2, y2: cy, type: 'outline' });
                lines.push({ x1: 0, y1: depth, x2: rx1, y2: cy, type: 'outline' });
            } else {
                const rl = Math.max(0, depth - width);
                const ry1 = (depth - rl) / 2;
                const ry2 = (depth + rl) / 2;

                lines.push({ x1: cx, y1: ry1, x2: cx, y2: ry2, type: 'outline' }); // Ridge
                lines.push({ x1: 0, y1: 0, x2: cx, y2: ry1, type: 'outline' });
                lines.push({ x1: width, y1: 0, x2: width, y2: ry1, type: 'outline' });
                lines.push({ x1: width, y1: depth, x2: cx, y2: ry2, type: 'outline' });
                lines.push({ x1: 0, y1: depth, x2: 0, y2: ry2, type: 'outline' });
            }
        } else if (style === 'gable') {
            // Gable: Ridge runs along long axis. 
            // Roof planes slope down to eaves.
            // Ends are vertical (Gable ends).
            // So Top View is just a Ridge Line in the center.

            const cx = width / 2;
            const cy = depth / 2;
            const ridgeRunsLeftRight = width >= depth;

            if (ridgeRunsLeftRight) {
                // Ridge L-R
                lines.push({ x1: 0, y1: cy, x2: width, y2: cy, type: 'outline' });
            } else {
                // Ridge F-B
                lines.push({ x1: cx, y1: 0, x2: cx, y2: depth, type: 'outline' });
            }
        }
        // Others (Shed, Flat) default to just Outline drawn at start
    }
}
